/**
 * Durable data for dsh-tech-digest.
 *
 * Everything the plugin owns lives under `$DSH_HOME/plugin-data/dsh-tech-digest`:
 * settings, the user's sources and directions, the seen/digest state, one JSON
 * file per digest, and the saved-Markdown ledger. Digests themselves are plain
 * JSON so they survive restarts and can be inspected without the UI.
 */
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { IANAZone } from 'luxon'

export const PLUGIN_ID = 'dsh-tech-digest'
export const PREFIX = `/${PLUGIN_ID}`
export const DSH_HOME = process.env.DSH_HOME || join(homedir(), '.dsh')
export const DATA_DIR = join(DSH_HOME, 'plugin-data', PLUGIN_ID)
export const DIGEST_DIR = join(DATA_DIR, 'digests')

const FILE = {
  settings: join(DATA_DIR, 'settings.json'),
  sources: join(DATA_DIR, 'sources.json'),
  topics: join(DATA_DIR, 'topics.json'),
  state: join(DATA_DIR, 'state.json'),
  saved: join(DATA_DIR, 'saved.json'),
  index: join(DIGEST_DIR, 'index.json'),
}

export const SOURCE_TYPES = ['feed', 'modelscope', 'hackernews', 'github-trending', 'github-releases']
export const SOURCE_KINDS = ['blog', 'doc', 'paper', 'project', 'community']
export const CADENCES = ['daily', 'weekdays', 'weekly']

export function digestPath(id) {
  return join(DIGEST_DIR, `${id}.json`)
}

export function newId(prefix) {
  return `${prefix}_${randomUUID().replaceAll('-', '').slice(0, 12)}`
}

export function itemIdFor(url, title) {
  const key = url || title || randomUUID()
  return `it_${createHash('sha1').update(String(key)).digest('hex').slice(0, 16)}`
}

export function defaultSources() {
  return [
    {
      id: 'src_vllm_blog',
      name: 'vLLM Blog',
      type: 'feed',
      kind: 'blog',
      url: 'https://vllm.ai/blog/rss.xml',
      enabled: true,
      weight: 1.4,
    },
    {
      id: 'src_vllm_releases',
      name: 'vLLM Releases',
      type: 'github-releases',
      kind: 'project',
      url: 'https://api.github.com/repos/vllm-project/vllm/releases?per_page=15',
      enabled: true,
      weight: 1.1,
    },
    {
      id: 'src_sglang_releases',
      name: 'SGLang Releases',
      type: 'github-releases',
      kind: 'project',
      url: 'https://api.github.com/repos/sgl-project/sglang/releases?per_page=15',
      enabled: true,
      weight: 1.1,
    },
    {
      id: 'src_nvidia_dev',
      name: 'NVIDIA Developer Blog',
      type: 'feed',
      kind: 'blog',
      url: 'https://developer.nvidia.com/blog/feed',
      enabled: true,
      weight: 1.2,
    },
    {
      id: 'src_modelscope',
      name: '魔搭社区',
      type: 'modelscope',
      kind: 'community',
      url: 'https://modelscope.cn/api/v1/articles?PageNumber=1&PageSize=50',
      enabled: true,
      weight: 1,
    },
    {
      id: 'src_arxiv_ai',
      name: 'arXiv AI',
      type: 'feed',
      kind: 'paper',
      url: 'https://export.arxiv.org/api/query?search_query=cat:cs.LG+OR+cat:cs.AI+OR+cat:cs.CL+OR+cat:cs.DC+OR+cat:cs.AR+OR+cat:cs.PF&sortBy=submittedDate&sortOrder=descending&max_results=40',
      enabled: true,
      weight: 1,
    },
    {
      id: 'src_hn',
      name: 'Hacker News',
      type: 'hackernews',
      kind: 'community',
      url: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=50',
      enabled: true,
      weight: 0.8,
    },
    {
      id: 'src_github_trending',
      name: 'GitHub Trending',
      type: 'github-trending',
      kind: 'project',
      url: 'https://api.github.com/search/repositories?q=created:%3E{date}+stars:%3E20&sort=stars&order=desc&per_page=30',
      enabled: true,
      weight: 0.8,
    },
  ]
}

export function defaultTopics() {
  return [
    {
      id: 'tp_inference',
      name: '推理引擎与部署',
      weight: 3,
      keywords: ['vllm', 'sglang', 'inference', 'serving', 'kv cache', 'quantization', 'tensorrt', '部署', '推理'],
    },
    {
      id: 'tp_training',
      name: '训练框架与系统',
      weight: 2,
      keywords: ['training', 'distributed', 'fsdp', 'megatron', 'deepspeed', '并行', '训练', 'checkpoint'],
    },
    {
      id: 'tp_gpu',
      name: 'AI 芯片与 GPU',
      weight: 2,
      keywords: ['gpu', 'cuda', 'nvidia', 'h100', 'b200', 'rocm', '芯片', '显存'],
    },
  ]
}

export function defaultSettings() {
  return {
    version: 1,
    model: { provider: '', model: '' },
    schedule: {
      enabled: true,
      cadence: 'daily',
      time: '08:30',
      weekdays: [1, 2, 3, 4, 5],
      timeZone: 'Asia/Shanghai',
    },
    saveDir: join(homedir(), 'dsh-digest'),
    maxCandidates: 36,
    maxItems: 10,
    perSourceCap: 3,
    freshnessDays: 14,
    seenDays: 30,
    modelTimeoutMs: 150000,
  }
}

export function emptyState() {
  return {
    version: 1,
    nextRunAt: null,
    lastRunAt: null,
    lastStatus: 'idle',
    lastError: null,
    lastDigestId: null,
    unread: false,
    seen: {},
    saved: {},
    sourceHealth: {},
  }
}

async function readJsonFile(path, fallback) {
  try {
    const raw = await readFile(path, 'utf8')
    return JSON.parse(raw)
  } catch {
    return typeof fallback === 'function' ? fallback() : fallback
  }
}

export async function writeJsonFile(path, value) {
  await mkdir(dirname(path), { recursive: true })
  const temp = `${path}.${randomUUID().slice(0, 8)}.tmp`
  await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  await rename(temp, path)
}

function clampInt(value, min, max, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.round(number)))
}

function cleanUrl(value) {
  if (typeof value !== 'string') return ''
  const text = value.trim()
  if (!text || text.length > 2000) return ''
  try {
    const url = new URL(text)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
    return url.toString()
  } catch {
    return ''
  }
}

export function cleanSettings(input) {
  const base = defaultSettings()
  if (!input || typeof input !== 'object') return base
  const schedule = input.schedule && typeof input.schedule === 'object' ? input.schedule : {}
  const time = /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(schedule.time || '')) ? String(schedule.time) : base.schedule.time
  const zone = String(schedule.timeZone || '')
  const weekdays = Array.isArray(schedule.weekdays)
    ? [...new Set(schedule.weekdays.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7))].sort((a, b) => a - b)
    : base.schedule.weekdays
  return {
    version: 1,
    model: {
      provider: typeof input.model?.provider === 'string' ? input.model.provider.slice(0, 120) : '',
      model: typeof input.model?.model === 'string' ? input.model.model.slice(0, 160) : '',
    },
    schedule: {
      enabled: input.schedule?.enabled !== false,
      cadence: CADENCES.includes(schedule.cadence) ? schedule.cadence : base.schedule.cadence,
      time,
      weekdays: weekdays.length > 0 ? weekdays : [1, 2, 3, 4, 5],
      timeZone: zone && IANAZone.isValidZone(zone) ? zone : base.schedule.timeZone,
    },
    saveDir: typeof input.saveDir === 'string' && input.saveDir.trim() ? input.saveDir.trim().slice(0, 500) : base.saveDir,
    maxCandidates: clampInt(input.maxCandidates, 10, 80, base.maxCandidates),
    maxItems: clampInt(input.maxItems, 3, 20, base.maxItems),
    perSourceCap: clampInt(input.perSourceCap, 1, 10, base.perSourceCap),
    freshnessDays: clampInt(input.freshnessDays, 1, 60, base.freshnessDays),
    seenDays: clampInt(input.seenDays, 7, 365, base.seenDays),
    modelTimeoutMs: clampInt(input.modelTimeoutMs, 30000, 600000, base.modelTimeoutMs),
  }
}

export function cleanSources(input) {
  const list = Array.isArray(input?.sources) ? input.sources.slice(0, 60) : []
  const seen = new Set()
  const sources = []
  for (const candidate of list) {
    if (!candidate || typeof candidate !== 'object') continue
    const name = typeof candidate.name === 'string' ? candidate.name.trim().slice(0, 80) : ''
    const url = cleanUrl(candidate.url)
    const type = SOURCE_TYPES.includes(candidate.type) ? candidate.type : ''
    if (!name || !url || !type) continue
    const id = typeof candidate.id === 'string' && /^[a-zA-Z0-9_-]{4,80}$/.test(candidate.id) ? candidate.id : newId('src')
    if (seen.has(id)) continue
    seen.add(id)
    sources.push({
      id,
      name,
      type,
      kind: SOURCE_KINDS.includes(candidate.kind) ? candidate.kind : 'blog',
      url,
      enabled: candidate.enabled !== false,
      weight: Math.min(5, Math.max(0.5, Number(candidate.weight) || 1)),
    })
  }
  return { version: 1, sources }
}

export function cleanTopics(input) {
  const list = Array.isArray(input?.topics) ? input.topics.slice(0, 40) : []
  const topics = []
  for (const candidate of list) {
    if (!candidate || typeof candidate !== 'object') continue
    const name = typeof candidate.name === 'string' ? candidate.name.trim().slice(0, 60) : ''
    if (!name) continue
    const keywords = Array.isArray(candidate.keywords)
      ? [...new Set(candidate.keywords.map((k) => String(k).trim()).filter((k) => k.length > 0 && k.length <= 40))].slice(0, 15)
      : []
    topics.push({
      id: typeof candidate.id === 'string' && /^[a-zA-Z0-9_-]{4,80}$/.test(candidate.id) ? candidate.id : newId('tp'),
      name,
      weight: Math.min(5, Math.max(1, Number(candidate.weight) || 1)),
      keywords,
    })
  }
  return { version: 1, topics }
}

export function cleanState(input, settings) {
  const base = emptyState()
  if (!input || typeof input !== 'object') return base
  const seen = {}
  const cutoff = Date.now() - settings.seenDays * 86400_000
  let count = 0
  for (const [key, value] of Object.entries(input.seen && typeof input.seen === 'object' ? input.seen : {})) {
    const at = Number(value)
    if (!Number.isFinite(at) || at < cutoff) continue
    seen[key] = at
    count += 1
    if (count >= 5000) break
  }
  const saved = {}
  for (const [key, value] of Object.entries(input.saved && typeof input.saved === 'object' ? input.saved : {})) {
    if (!value || typeof value !== 'object' || typeof value.path !== 'string') continue
    saved[key] = {
      itemId: key,
      digestId: typeof value.digestId === 'string' ? value.digestId : '',
      title: typeof value.title === 'string' ? value.title.slice(0, 300) : '',
      path: value.path.slice(0, 1000),
      savedAt: typeof value.savedAt === 'string' ? value.savedAt : '',
      bytes: Number(value.bytes) || 0,
      fullText: value.fullText !== false,
    }
  }
  const health = {}
  for (const [key, value] of Object.entries(input.sourceHealth && typeof input.sourceHealth === 'object' ? input.sourceHealth : {})) {
    if (!value || typeof value !== 'object') continue
    health[key] = {
      ok: value.ok === true,
      count: Number(value.count) || 0,
      at: typeof value.at === 'string' ? value.at : '',
      message: typeof value.message === 'string' ? value.message.slice(0, 300) : '',
    }
  }
  return {
    version: 1,
    nextRunAt: typeof input.nextRunAt === 'string' ? input.nextRunAt : null,
    lastRunAt: typeof input.lastRunAt === 'string' ? input.lastRunAt : null,
    lastStatus: typeof input.lastStatus === 'string' ? input.lastStatus.slice(0, 40) : 'idle',
    lastError: typeof input.lastError === 'string' ? input.lastError.slice(0, 1000) : null,
    lastDigestId: typeof input.lastDigestId === 'string' ? input.lastDigestId : null,
    unread: input.unread === true,
    seen,
    saved,
    sourceHealth: health,
  }
}

export async function loadSettings() {
  return cleanSettings(await readJsonFile(FILE.settings, defaultSettings))
}

export async function saveSettings(settings) {
  const clean = cleanSettings(settings)
  await writeJsonFile(FILE.settings, clean)
  return clean
}

export async function loadSources() {
  const value = await readJsonFile(FILE.sources, null)
  if (!value || !Array.isArray(value.sources) || value.sources.length === 0) {
    return { version: 1, sources: defaultSources() }
  }
  return cleanSources(value)
}

export async function saveSources(sources) {
  const clean = cleanSources({ sources })
  await writeJsonFile(FILE.sources, clean)
  return clean
}

export async function loadTopics() {
  const value = await readJsonFile(FILE.topics, null)
  if (!value || !Array.isArray(value.topics) || value.topics.length === 0) {
    return { version: 1, topics: defaultTopics() }
  }
  return cleanTopics(value)
}

export async function saveTopics(topics) {
  const clean = cleanTopics({ topics })
  await writeJsonFile(FILE.topics, clean)
  return clean
}

export async function loadState(settings) {
  return cleanState(await readJsonFile(FILE.state, emptyState), settings)
}

export async function saveState(state, settings) {
  const clean = cleanState(state, settings)
  await writeJsonFile(FILE.state, clean)
  return clean
}

export async function loadIndex() {
  const value = await readJsonFile(FILE.index, [])
  return Array.isArray(value) ? value : []
}

export async function saveIndex(index) {
  await writeJsonFile(FILE.index, index.slice(0, 400))
}

export async function loadDigest(id) {
  if (!/^dig_[a-zA-Z0-9_-]{4,80}$/.test(String(id || ''))) return null
  const value = await readJsonFile(digestPath(id), null)
  return value && typeof value === 'object' ? value : null
}

export async function saveDigest(digest) {
  await writeJsonFile(digestPath(digest.id), digest)
}

export async function ensureDataDir() {
  await mkdir(DIGEST_DIR, { recursive: true })
}

export { FILE as DATA_FILES }
