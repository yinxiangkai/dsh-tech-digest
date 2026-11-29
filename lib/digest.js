/**
 * One digest run: fetch every enabled source, drop duplicates and already-seen
 * entries, pre-rank cheaply, ask the chosen model for a rerank, enforce source
 * diversity, then ask the model for Chinese summaries. The digest is a plain
 * JSON record; the caller persists it and marks the picked items as seen.
 */
import { DateTime } from 'luxon'
import { fetchAllSources, dedupeItems, ageInDays, heuristicScore } from './sources.js'
import { resolveModel, rerankCandidates, summarizeItems } from './llm.js'
import { newId } from './store.js'

function clip(value, limit) {
  const text = String(value || '').trim()
  return text.length <= limit ? text : `${text.slice(0, limit)}…`
}

function pickWithDiversity(ranked, maxItems, perSourceCap) {
  const picked = []
  const counts = new Map()
  for (const item of ranked) {
    if (picked.length >= maxItems) break
    const used = counts.get(item.sourceId) || 0
    if (used >= perSourceCap) continue
    picked.push(item)
    counts.set(item.sourceId, used + 1)
  }
  if (picked.length < Math.min(maxItems, ranked.length)) {
    const chosen = new Set(picked.map((item) => item.id))
    for (const item of ranked) {
      if (picked.length >= maxItems) break
      if (chosen.has(item.id)) continue
      picked.push(item)
      chosen.add(item.id)
    }
  }
  return picked
}

export async function generateDigest({ ctx, settings, sources, topics, state, onProgress = () => {} }) {
  let model
  try {
    model = resolveModel(ctx, settings)
  } catch (cause) {
    return { ok: false, reason: 'model', error: String(cause.message || cause) }
  }

  onProgress({ phase: 'fetch', message: '正在抓取信息源…' })
  const { items, health, errors } = await fetchAllSources(sources, { timeout: 35000 })
  const deduped = dedupeItems(items)
  const fresh = deduped.filter((item) => ageInDays(item.publishedAt) <= settings.freshnessDays)
  const unseen = fresh.filter((item) => !state.seen?.[item.id])
  const ranked = unseen
    .map((item) => ({ ...item, heuristic: heuristicScore(item, topics) }))
    .sort((left, right) => right.heuristic - left.heuristic)
  const candidates = ranked.slice(0, settings.maxCandidates)

  if (candidates.length === 0) {
    return {
      ok: false,
      reason: 'empty',
      error: '没有新的候选内容：可以调大「时效窗口」，或检查信息源是否抓取成功。',
      health,
      errors,
      stats: { fetched: items.length, deduped: deduped.length, fresh: fresh.length, candidates: 0 },
    }
  }

  onProgress({ phase: 'score', message: `${candidates.length} 条候选，模型正在精排…` })
  const fallback = new Map(
    candidates.map((item) => [
      item.id,
      { score: Math.max(0, Math.min(100, item.heuristic)), reason: '模型不可用，按关键词与时效排序', tags: [] },
    ]),
  )
  let scored = fallback
  let rerankError = null
  let rerankUsage = null
  try {
    const result = await rerankCandidates(ctx, { model, topics, candidates, timeoutMs: settings.modelTimeoutMs })
    scored = result.byId
    rerankUsage = result.usage
  } catch (cause) {
    rerankError = String(cause.message || cause)
  }

  const reranked = candidates
    .map((item) => {
      const entry = scored.get(item.id)
      const tags = [...new Set([...(entry?.tags || []), ...(item.tags || []).slice(0, 3)])].slice(0, 5)
      return {
        ...item,
        score: entry ? entry.score : item.heuristic,
        reason: entry?.reason || '',
        tags,
      }
    })
    .sort((left, right) => right.score - left.score)

  const picked = pickWithDiversity(reranked, settings.maxItems, settings.perSourceCap)

  onProgress({ phase: 'summary', message: `已选出 ${picked.length} 条，模型正在写中文概述…` })
  let summaries = new Map()
  let summaryError = null
  let summaryUsage = null
  try {
    const result = await summarizeItems(ctx, { model, items: picked, timeoutMs: settings.modelTimeoutMs })
    summaries = result.byId
    summaryUsage = result.usage
  } catch (cause) {
    summaryError = String(cause.message || cause)
  }

  const now = DateTime.now()
  const zone = settings.schedule.timeZone
  const digest = {
    id: newId('dig'),
    createdAt: now.toUTC().toISO(),
    dateLabel: now.setZone(zone).toFormat('yyyy-LL-dd'),
    status: rerankError || summaryError || errors.length > 0 ? 'partial' : 'ok',
    model,
    items: picked.map((item) => {
      const summary = summaries.get(item.id)
      return {
        id: item.id,
        title: item.title,
        url: item.url,
        sourceId: item.sourceId,
        sourceName: item.sourceName,
        sourceKind: item.sourceKind,
        publishedAt: item.publishedAt,
        author: item.author,
        score: Math.round(item.score),
        reason: item.reason,
        tags: item.tags,
        summary: summary?.summary || clip(item.abstract, 260),
        points: summary?.points || [],
        why: summary?.why || '',
        abstract: clip(item.abstract, 900),
        metrics: item.metrics || {},
        extra: item.extra || {},
      }
    }),
    stats: {
      sources: sources.filter((source) => source.enabled !== false).length,
      fetched: items.length,
      deduped: deduped.length,
      fresh: fresh.length,
      candidates: candidates.length,
      picked: picked.length,
      rerankError,
      summaryError,
      usage: {
        rerank: rerankUsage || null,
        summary: summaryUsage || null,
      },
      sourceErrors: errors,
    },
  }
  return { ok: true, digest, health, errors }
}
