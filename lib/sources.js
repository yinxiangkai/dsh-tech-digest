/**
 * Source adapters. Every adapter returns the same candidate shape:
 * `{ id, title, url, sourceId, sourceName, sourceKind, publishedAt, author,
 *    abstract, tags, metrics, extra }`.
 *
 * Nothing here scores content; `lib/digest.js` owns selection. A source that
 * fails only marks its own health entry, never the whole run.
 */
import Parser from 'rss-parser'
import { parseHTML } from 'linkedom'
import { itemIdFor } from './store.js'

const UA = 'dsh-tech-digest/0.1 (local DSH plugin)'
const MAX_BYTES = 8 * 1024 * 1024
const ABSTRACT_LIMIT = 1200

const parser = new Parser({
  timeout: 30000,
  headers: { 'User-Agent': UA },
  customFields: {
    item: [
      ['content:encoded', 'encoded'],
      ['dc:creator', 'dcCreator'],
      ['dc:date', 'dcDate'],
    ],
  },
})

export async function fetchText(url, { timeout = 30000, maxBytes = MAX_BYTES } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'user-agent': UA,
        accept: 'application/atom+xml, application/rss+xml, application/xml, text/xml, application/json, text/html;q=0.8, */*;q=0.5',
      },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`)
    const text = await response.text()
    if (text.length > maxBytes) throw new Error(`响应过大：${Math.round(text.length / 1024 / 1024)} MB`)
    return text
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchJson(url, options) {
  const text = await fetchText(url, options)
  return JSON.parse(text)
}

export function textOfHtml(html) {
  if (typeof html !== 'string' || html.length === 0) return ''
  try {
    const { document } = parseHTML(`<div id="digest-root">${html}</div>`)
    return (document.getElementById('digest-root')?.textContent || '').replace(/\s+/g, ' ').trim()
  } catch {
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  }
}

function clip(text, limit = ABSTRACT_LIMIT) {
  const value = typeof text === 'string' ? text.replace(/\r\n/g, '\n').trim() : ''
  if (value.length <= limit) return value
  return `${value.slice(0, limit)}…`
}

export function normalizeUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return ''
  try {
    const url = new URL(raw.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|igshid|spm|ref|source|from)/i.test(key)) url.searchParams.delete(key)
    }
    if (url.hostname === 'arxiv.org' || url.hostname === 'www.arxiv.org') url.protocol = 'https:'
    let text = url.toString()
    if (text.endsWith('/') && url.pathname !== '/') text = text.slice(0, -1)
    return text
  } catch {
    return ''
  }
}

function toIso(value, fallbackNow = false) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value > 1e12 ? value : value * 1000
    return new Date(ms).toISOString()
  }
  const time = Date.parse(value || '')
  if (Number.isFinite(time)) return new Date(time).toISOString()
  return fallbackNow ? new Date().toISOString() : ''
}

function makeItem(source, raw) {
  const title = clip(textOfHtml(raw.title || ''), 300)
  if (!title) return null
  const url = normalizeUrl(raw.url)
  if (!url) return null
  return {
    id: itemIdFor(url, title),
    title,
    url,
    sourceId: source.id,
    sourceName: source.name,
    sourceKind: source.kind || 'blog',
    publishedAt: raw.publishedAt || '',
    author: raw.author || '',
    abstract: clip(raw.abstract || ''),
    tags: Array.isArray(raw.tags) ? raw.tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 10) : [],
    metrics: raw.metrics || {},
    extra: raw.extra || {},
  }
}

async function fetchFeed(source) {
  const text = await fetchText(source.url)
  const feed = await parser.parseString(text)
  const items = []
  for (const entry of (feed.items || []).slice(0, 80)) {
    const content = entry.encoded || entry.content || entry.summary || ''
    const url = entry.link || entry.guid || entry.id || ''
    items.push(
      makeItem(source, {
        title: entry.title || '',
        url,
        publishedAt: toIso(entry.isoDate || entry.pubDate || entry.updated || entry.dcDate),
        author: entry.creator || entry.dcCreator || entry.author || '',
        abstract: entry.contentSnippet || textOfHtml(content) || entry.summary || '',
        tags: entry.categories || [],
        extra: { feedTitle: feed.title || '' },
      }),
    )
  }
  return items.filter(Boolean)
}

async function fetchModelscope(source) {
  const endpoint = source.url || 'https://modelscope.cn/api/v1/articles?PageNumber=1&PageSize=50'
  const data = await fetchJson(endpoint)
  const list = data?.Data?.Articles
  if (!Array.isArray(list)) throw new Error('魔搭接口没有返回文章列表')
  const items = []
  for (const article of list.slice(0, 80)) {
    const title = String(article.Title || '').trim()
    const desc = String(article.Desc || '').trim()
    if (!title) continue
    if (/canary|tarticle|^test\b/i.test(title) || /^article description$/i.test(desc)) continue
    if (article.Status === 0) continue
    const url = article.Url || `https://modelscope.cn/community/${article.Id}`
    let tags = []
    try {
      tags = JSON.parse(article.Tags || '[]')
    } catch {
      tags = []
    }
    items.push(
      makeItem(source, {
        title,
        url,
        publishedAt: toIso(article.GmtPublished || article.GmtCreated || article.GmtModified),
        author: article.NickName || '',
        abstract: [desc, Array.isArray(tags) ? tags.join(' / ') : ''].filter(Boolean).join(' — '),
        tags: Array.isArray(tags) ? tags : [],
        metrics: { stars: Number(article.Stars) || 0, clicks: Number(article.Click) || 0 },
        extra: { modelscopeId: article.Id },
      }),
    )
  }
  return items.filter(Boolean)
}

async function fetchHackerNews(source) {
  const data = await fetchJson(source.url || 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=50')
  const hits = Array.isArray(data?.hits) ? data.hits : []
  const items = []
  for (const hit of hits.slice(0, 80)) {
    if (!hit || !hit.title) continue
    const url = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`
    const points = Number(hit.points) || 0
    const comments = Number(hit.num_comments) || 0
    items.push(
      makeItem(source, {
        title: hit.title,
        url,
        publishedAt: toIso(hit.created_at, true),
        author: hit.author || '',
        abstract: [`${points} points · ${comments} comments`, textOfHtml(hit.story_text || '')].filter(Boolean).join(' — '),
        tags: Array.isArray(hit._tags) ? hit._tags.filter((tag) => tag !== 'front_page' && tag !== 'story') : [],
        metrics: { points, comments },
        extra: { hnId: hit.objectID, hnUrl: `https://news.ycombinator.com/item?id=${hit.objectID}` },
      }),
    )
  }
  return items.filter(Boolean)
}

function plainFromMarkdown(markdown) {
  return String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

async function fetchGithubTrending(source) {
  const days = 7
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10)
  let url = source.url || ''
  url = url.replaceAll('{date}', since).replaceAll('%7Bdate%7D', since)
  if (!url.includes('api.github.com')) {
    url = `https://api.github.com/search/repositories?q=created:%3E${since}+stars:%3E20&sort=stars&order=desc&per_page=30`
  }
  const data = await fetchJson(url, { timeout: 30000 })
  const repos = Array.isArray(data?.items) ? data.items : []
  const items = []
  for (const repo of repos.slice(0, 40)) {
    if (!repo || !repo.full_name || !repo.html_url) continue
    items.push(
      makeItem(source, {
        title: repo.full_name,
        url: repo.html_url,
        publishedAt: toIso(repo.created_at, true),
        author: repo.owner?.login || '',
        abstract: [
          repo.description || '',
          repo.language ? `语言：${repo.language}` : '',
          `${Number(repo.stargazers_count) || 0} stars`,
          `${Number(repo.forks_count) || 0} forks`,
        ].filter(Boolean).join(' — '),
        tags: [repo.language, ...(Array.isArray(repo.topics) ? repo.topics : [])].filter(Boolean).slice(0, 8),
        metrics: { stars: Number(repo.stargazers_count) || 0, forks: Number(repo.forks_count) || 0 },
      }),
    )
  }
  return items.filter(Boolean)
}

async function fetchGithubReleases(source) {
  let url = source.url || ''
  const match = url.match(/^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/?#]+)/)
  if (match && !url.includes('api.github.com')) {
    url = `https://api.github.com/repos/${match[1]}/${match[2]}/releases?per_page=15`
  }
  const data = await fetchJson(url, { timeout: 30000 })
  const releases = Array.isArray(data) ? data : []
  const items = []
  for (const release of releases.slice(0, 20)) {
    if (!release || !release.html_url) continue
    const title = String(release.name || release.tag_name || '').trim()
    if (!title) continue
    items.push(
      makeItem(source, {
        title,
        url: release.html_url,
        publishedAt: toIso(release.published_at || release.created_at),
        author: release.author?.login || '',
        abstract: plainFromMarkdown(release.body || ''),
        tags: release.tag_name ? [release.tag_name] : [],
        metrics: { prerelease: release.prerelease === true },
      }),
    )
  }
  return items.filter(Boolean)
}

export async function fetchSource(source, options = {}) {
  const timeout = Number(options.timeout) || 30000
  switch (source.type) {
    case 'feed':
      return fetchFeed(source)
    case 'modelscope':
      return fetchModelscope(source)
    case 'hackernews':
      return fetchHackerNews(source)
    case 'github-trending':
      return fetchGithubTrending(source)
    case 'github-releases':
      return fetchGithubReleases(source)
    default:
      throw new Error(`未知的信息源类型：${source.type}`)
  }
}

export async function fetchAllSources(sources, { timeout = 30000 } = {}) {
  const enabled = sources.filter((source) => source.enabled !== false)
  const settled = await Promise.allSettled(enabled.map((source) => fetchSource(source, { timeout })))
  const items = []
  const health = {}
  const errors = []
  settled.forEach((result, index) => {
    const source = enabled[index]
    const at = new Date().toISOString()
    if (result.status === 'fulfilled') {
      items.push(...result.value)
      health[source.id] = { ok: true, count: result.value.length, at, message: '' }
    } else {
      const message = String(result.reason?.message || result.reason || '抓取失败')
      health[source.id] = { ok: false, count: 0, at, message }
      errors.push({ sourceId: source.id, sourceName: source.name, message })
    }
  })
  return { items, health, errors }
}

function titleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .slice(0, 90)
}

function richness(item) {
  return (item.abstract?.length || 0) + (item.sourceKind === 'community' ? 0 : 200)
}

/** Collapse duplicate URLs and near-identical titles, preferring the richer entry. */
export function dedupeItems(items) {
  const byUrl = new Map()
  const byTitle = new Map()
  for (const item of items) {
    const key = titleKey(item.title)
    const existingUrl = byUrl.get(item.url)
    if (existingUrl) continue
    const existingTitle = key ? byTitle.get(key) : undefined
    if (existingTitle) {
      if (richness(item) <= richness(existingTitle)) continue
      byUrl.delete(existingTitle.url)
    }
    byUrl.set(item.url, item)
    if (key) byTitle.set(key, item)
  }
  return [...byUrl.values()]
}

export function ageInDays(iso) {
  const time = Date.parse(iso || '')
  if (!Number.isFinite(time)) return 0
  return Math.max(0, (Date.now() - time) / 86400_000)
}

/** Deterministic pre-rank used before the model sees candidates, and as a fallback. */
export function heuristicScore(item, topics) {
  const text = `${item.title} ${item.abstract}`.toLowerCase()
  let score = 0
  for (const topic of topics) {
    let hits = 0
    for (const keyword of [topic.name, ...(topic.keywords || [])]) {
      const value = String(keyword || '').toLowerCase().trim()
      if (value && text.includes(value)) hits += 1
    }
    score += Math.min(hits, 6) * (Number(topic.weight) || 1) * 5
  }
  const age = ageInDays(item.publishedAt)
  score += Math.max(0, 14 - age) * 1.2
  score += Math.min(6, Math.log10(1 + (Number(item.metrics?.points) || Number(item.metrics?.stars) || 0)) * 2)
  return Math.max(0, Math.min(100, Math.round(score)))
}
