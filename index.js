/**
 * dsh-tech-digest — Host half.
 *
 * Owns:
 *   1. a small same-origin JSON API under `/dsh-tech-digest/api` for the panel;
 *   2. source fetching, model rerank/summary, digest storage;
 *   3. a wall-clock timer (plus startup catch-up) — the page-only push means no
 *      Session delivery and therefore no Host Schedule task;
 *   4. deterministic full-text extraction into user-named Markdown files.
 *
 * Nothing here needs an agent turn; the chosen model is called directly through
 * the Host `llm` service.
 */
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import * as store from './lib/store.js'
import { fetchSource } from './lib/sources.js'
import { availableModels, resolveModel } from './lib/llm.js'
import { generateDigest } from './lib/digest.js'
import { nextRunAt, describeSchedule } from './lib/schedule.js'
import { saveMarkdown, SaveError } from './lib/markdown.js'

export const name = 'dsh-tech-digest'
export const inject = ['webServer']

const API_HEADER = 'x-dsh-digest'
const MAX_BODY = 2 * 1024 * 1024
const MAX_TIMER_MS = 2_000_000_000

const runtime = {
  running: false,
  runId: null,
  phase: 'idle',
  message: '',
  startedAt: null,
  lastFinishedAt: null,
}

const cache = { settings: null, state: null }

let timer = null
let disposed = false
let ctxRef = null

function sendJson(res, status, value) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(value))
}

function ok(res, value) {
  sendJson(res, 200, { ok: true, value: value ?? null })
}

function fail(res, status, code, message) {
  sendJson(res, status, { ok: false, error: { code, message } })
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw Object.assign(new Error('请求体过大'), { code: 'BODY_TOO_LARGE' })
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw) return {}
  return JSON.parse(raw)
}

/** Same-origin check for state-changing requests (DSH may sit behind a proxy). */
function sameOrigin(req) {
  const origin = req.headers.origin
  const host = req.headers.host
  if (typeof origin !== 'string' || origin.length === 0) return true
  if (typeof host !== 'string' || host.length === 0) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

function clip(value, limit) {
  const text = String(value || '').trim()
  return text.length <= limit ? text : `${text.slice(0, limit)}…`
}

async function ensureSeeds() {
  await mkdir(store.DATA_DIR, { recursive: true })
  if (!existsSync(store.DATA_FILES.settings)) await store.saveSettings(store.defaultSettings())
  if (!existsSync(store.DATA_FILES.sources)) await store.saveSources(store.defaultSources())
  if (!existsSync(store.DATA_FILES.topics)) await store.saveTopics(store.defaultTopics())
  if (!existsSync(store.DATA_FILES.state)) {
    const settings = await store.loadSettings()
    const state = store.emptyState()
    state.nextRunAt = settings.schedule.enabled ? nextRunAt(settings.schedule) : null
    await store.saveState(state, settings)
  }
}

async function refreshCache() {
  cache.settings = await store.loadSettings()
  cache.state = await store.loadState(cache.settings)
  if (!cache.settings.schedule.enabled) {
    if (cache.state.nextRunAt) {
      cache.state.nextRunAt = null
      await store.saveState(cache.state, cache.settings)
    }
    return cache
  }
  if (!cache.state.nextRunAt) {
    cache.state.nextRunAt = nextRunAt(cache.settings.schedule)
    await store.saveState(cache.state, cache.settings)
  }
  return cache
}

function clearTimer() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
}

function armTimer() {
  clearTimer()
  if (disposed || !cache.settings || !cache.state) return
  if (!cache.settings.schedule.enabled) return
  let target = Date.parse(cache.state.nextRunAt || '')
  if (!Number.isFinite(target)) {
    target = Date.parse(nextRunAt(cache.settings.schedule))
    cache.state.nextRunAt = new Date(target).toISOString()
  }
  const delay = target - Date.now()
  if (delay <= 0) {
    timer = setTimeout(() => {
      timer = null
      startRun('catch-up')
    }, 4000)
  } else if (delay > MAX_TIMER_MS) {
    timer = setTimeout(() => {
      timer = null
      armTimer()
    }, MAX_TIMER_MS)
  } else {
    timer = setTimeout(() => {
      timer = null
      startRun('schedule')
    }, delay)
  }
}

async function finishRun(settings, state, patch) {
  Object.assign(state, patch)
  state.nextRunAt = settings.schedule.enabled ? nextRunAt(settings.schedule, Date.now() + 2000) : null
  cache.settings = settings
  cache.state = await store.saveState(state, settings)
}

function startRun(reason) {
  if (disposed) return { started: false, code: 'DISPOSED', error: '插件已卸载' }
  if (runtime.running) return { started: false, code: 'RUNNING', error: '正在生成中，请稍候' }
  runtime.running = true
  runtime.runId = store.newId('run')
  runtime.phase = 'fetch'
  runtime.message = '准备中…'
  runtime.startedAt = new Date().toISOString()
  runtime.lastFinishedAt = null

  ;(async () => {
    let settings = null
    let state = null
    try {
      settings = await store.loadSettings()
      const sourcesFile = await store.loadSources()
      const topicsFile = await store.loadTopics()
      state = await store.loadState(settings)
      const result = await generateDigest({
        ctx: ctxRef,
        settings,
        sources: sourcesFile.sources,
        topics: topicsFile.topics,
        state,
        onProgress: (progress) => {
          runtime.phase = progress.phase
          runtime.message = progress.message
        },
      })
      if (disposed) return
      if (result.ok) {
        const digest = result.digest
        await store.saveDigest(digest)
        const index = await store.loadIndex()
        await store.saveIndex([
          {
            id: digest.id,
            createdAt: digest.createdAt,
            dateLabel: digest.dateLabel,
            itemCount: digest.items.length,
            status: digest.status,
            model: digest.model,
          },
          ...index.filter((entry) => entry.id !== digest.id),
        ])
        for (const item of digest.items) state.seen[item.id] = Date.now()
        const partial = [digest.stats.rerankError, digest.stats.summaryError].filter(Boolean).join('；')
        await finishRun(settings, state, {
          lastDigestId: digest.id,
          unread: true,
          lastStatus: digest.status,
          lastError: partial || (digest.stats.sourceErrors?.length ? `${digest.stats.sourceErrors.length} 个信息源抓取失败` : null),
          lastRunAt: new Date().toISOString(),
          sourceHealth: { ...state.sourceHealth, ...(result.health || {}) },
        })
      } else {
        await finishRun(settings, state, {
          lastStatus: result.reason === 'empty' ? 'empty' : 'error',
          lastError: result.error,
          lastRunAt: new Date().toISOString(),
          sourceHealth: { ...state.sourceHealth, ...(result.health || {}) },
        })
      }
    } catch (cause) {
      const message = String(cause?.message || cause)
      try {
        const fallbackSettings = settings || (await store.loadSettings())
        const fallbackState = state || (await store.loadState(fallbackSettings))
        await finishRun(fallbackSettings, fallbackState, {
          lastStatus: 'error',
          lastError: message,
          lastRunAt: new Date().toISOString(),
        })
      } catch {
        // keep the in-memory failure; the next status read still reports it
      }
      ctxRef?.logger?.warn?.(`dsh-tech-digest run failed: ${message}`)
    } finally {
      runtime.running = false
      runtime.phase = 'idle'
      runtime.message = ''
      runtime.startedAt = null
      runtime.lastFinishedAt = new Date().toISOString()
      armTimer()
    }
  })()

  return { started: true, runId: runtime.runId, reason }
}

async function statusPayload() {
  await refreshCache()
  const settings = cache.settings
  const state = cache.state
  const index = await store.loadIndex()
  const latest = index[0] ? await store.loadDigest(index[0].id) : null
  const sources = await store.loadSources()
  const topics = await store.loadTopics()
  return {
    version: '0.1.0',
    now: new Date().toISOString(),
    dataDir: store.DATA_DIR,
    settings,
    schedule: {
      enabled: settings.schedule.enabled,
      description: describeSchedule(settings.schedule),
      nextRunAt: state.nextRunAt,
      lastRunAt: state.lastRunAt,
      lastStatus: state.lastStatus,
      lastError: state.lastError,
    },
    unread: state.unread,
    latest: latest
      ? {
          id: latest.id,
          dateLabel: latest.dateLabel,
          createdAt: latest.createdAt,
          itemCount: latest.items?.length || 0,
          status: latest.status,
        }
      : null,
    runtime: { ...runtime },
    health: state.sourceHealth,
    savedCount: Object.keys(state.saved || {}).length,
    sources: sources.sources,
    topics: topics.topics,
  }
}

async function apiRoute(ctx, endpoint, req, res) {
  if (endpoint === 'status' && req.method === 'GET') {
    return ok(res, await statusPayload())
  }
  if (endpoint === 'models' && req.method === 'GET') {
    return ok(res, await availableModels(ctx))
  }
  if (endpoint === 'digests' && req.method === 'GET') {
    const index = await store.loadIndex()
    return ok(res, index.slice(0, 120))
  }
  if (endpoint === 'saved' && req.method === 'GET') {
    await refreshCache()
    const entries = Object.values(cache.state.saved || {}).sort((left, right) =>
      String(right.savedAt).localeCompare(String(left.savedAt)),
    )
    return ok(res, entries)
  }
  if (endpoint === 'digest' && req.method === 'GET') {
    const id = new URL(req.url || '/', 'http://localhost').searchParams.get('id') || ''
    const digest = await store.loadDigest(id)
    if (!digest) return fail(res, 404, 'NOT_FOUND', '没有这一期速览')
    await refreshCache()
    const saved = {}
    for (const item of digest.items || []) {
      const record = cache.state.saved?.[item.id]
      if (record) saved[item.id] = { path: record.path, savedAt: record.savedAt, fullText: record.fullText }
    }
    return ok(res, { digest, saved })
  }

  if (req.method !== 'POST') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'use GET or POST')
  if (!sameOrigin(req)) return fail(res, 403, 'ORIGIN_BLOCKED', 'cross-origin request refused')
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
    return fail(res, 415, 'CONTENT_TYPE', 'application/json is required')
  }

  if (endpoint === 'run') {
    const settings = await store.loadSettings()
    try {
      resolveModel(ctx, settings)
    } catch (cause) {
      return fail(res, 400, 'MODEL_REQUIRED', String(cause.message || cause))
    }
    const result = startRun('manual')
    if (!result.started) return fail(res, 409, result.code, result.error)
    return ok(res, result)
  }

  if (endpoint === 'read') {
    const body = await readJson(req)
    await refreshCache()
    if (cache.state.lastDigestId && cache.state.lastDigestId === body.id) {
      cache.state.unread = false
      cache.state = await store.saveState(cache.state, cache.settings)
    }
    return ok(res, { unread: cache.state.unread })
  }

  if (endpoint === 'settings') {
    const body = await readJson(req)
    const settings = await store.saveSettings(body.settings)
    await refreshCache()
    cache.state.nextRunAt = settings.schedule.enabled ? nextRunAt(settings.schedule, Date.now() + 1000) : null
    cache.state = await store.saveState(cache.state, settings)
    armTimer()
    return ok(res, { settings, nextRunAt: cache.state.nextRunAt })
  }

  if (endpoint === 'sources') {
    const body = await readJson(req)
    const saved = await store.saveSources(body.sources)
    return ok(res, saved)
  }

  if (endpoint === 'sources/test') {
    const body = await readJson(req)
    const saved = store.cleanSources({ sources: [body.source] })
    const source = saved.sources[0]
    if (!source) return fail(res, 400, 'BAD_SOURCE', '信息源信息不完整')
    const startedAt = Date.now()
    let items
    try {
      items = await fetchSource(source, { timeout: 35000 })
    } catch (cause) {
      return fail(res, 400, 'SOURCE_FAILED', String(cause?.message || cause))
    }
    return ok(res, {
      ok: true,
      count: items.length,
      ms: Date.now() - startedAt,
      sample: items.slice(0, 3).map((item) => ({ title: item.title, url: item.url, publishedAt: item.publishedAt })),
    })
  }

  if (endpoint === 'topics') {
    const body = await readJson(req)
    const saved = await store.saveTopics(body.topics)
    return ok(res, saved)
  }

  if (endpoint === 'save-md') {
    const body = await readJson(req)
    const digest = await store.loadDigest(body.digestId)
    if (!digest) return fail(res, 404, 'NOT_FOUND', '没有这一期速览')
    const item = (digest.items || []).find((entry) => entry.id === body.itemId)
    if (!item) return fail(res, 404, 'NOT_FOUND', '这一期里没有该条目')
    const settings = await store.loadSettings()
    try {
      const result = await saveMarkdown({
        settings,
        item,
        filename: body.filename,
        dir: body.dir,
        force: body.force === true,
      })
      await refreshCache()
      cache.state.saved[item.id] = {
        itemId: item.id,
        digestId: digest.id,
        title: item.title,
        path: result.path,
        savedAt: new Date().toISOString(),
        bytes: result.bytes,
        fullText: result.fullText,
      }
      cache.state = await store.saveState(cache.state, settings)
      return ok(res, result)
    } catch (cause) {
      if (cause instanceof SaveError) {
        return fail(res, cause.code === 'FILE_EXISTS' ? 409 : 400, cause.code, cause.message)
      }
      return fail(res, 500, 'SAVE_FAILED', String(cause?.message || cause))
    }
  }

  if (endpoint === 'saved/remove') {
    const body = await readJson(req)
    await refreshCache()
    if (body.itemId && cache.state.saved?.[body.itemId]) {
      delete cache.state.saved[body.itemId]
      cache.state = await store.saveState(cache.state, cache.settings)
    }
    return ok(res, { removed: body.itemId || null })
  }

  return fail(res, 404, 'NOT_FOUND', `unknown endpoint: ${endpoint}`)
}

export function apply(ctx) {
  ctxRef = ctx
  disposed = false
  ctx.effect(
    () => () => {
      disposed = true
      clearTimer()
    },
    'dsh-tech-digest: timer cleanup',
  )

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: store.PREFIX,
        async handler(req, res) {
          try {
            const connection = ctx.get('connection')
            if (connection) {
              const rejection = connection.requestRejection({ headers: req.headers })
              if (rejection) return fail(res, rejection, 'UNAUTHENTICATED', 'DSH 登录已失效，请刷新页面后重试')
            }
            if (req.headers[API_HEADER] !== '1') {
              return fail(res, 403, 'FORBIDDEN', 'missing API header')
            }
            const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
            if (!url.pathname.startsWith(`${store.PREFIX}/api/`)) {
              return fail(res, 404, 'NOT_FOUND', 'not found')
            }
            const endpoint = url.pathname.slice(`${store.PREFIX}/api/`.length)
            return await apiRoute(ctx, endpoint, req, res)
          } catch (cause) {
            if (cause?.code === 'BODY_TOO_LARGE') return fail(res, 413, 'BODY_TOO_LARGE', '请求体过大')
            if (cause instanceof SyntaxError) return fail(res, 400, 'BAD_JSON', '请求体不是合法 JSON')
            return fail(res, 500, 'INTERNAL', String(cause?.message || cause))
          }
        },
      }),
    'dsh-tech-digest: API routes',
  )

  ;(async () => {
    try {
      await ensureSeeds()
      await refreshCache()
      armTimer()
    } catch (cause) {
      ctx.logger?.warn?.(`dsh-tech-digest init failed: ${String(cause?.message || cause)}`)
    }
  })()
}

export { startRun }
