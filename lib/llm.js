/**
 * Model calls for ranking and summarising. The plugin talks to the Host `llm`
 * service directly, so it uses the user's chosen provider/model and the same
 * credentials as the rest of DSH. No agent turn is involved.
 */
const RERANK_SYSTEM = `你是一个技术情报筛选器，服务于关注 AI 基础设施（推理、训练、GPU、部署）的中文工程师。
你的任务：根据用户给出的关注方向和候选内容，为每条候选打 0-100 的相关性分数，并给出中文理由和主题标签。
评分只看内容与方向的匹配度、技术价值和时效性，不要因为来源名气或热度加分。
严格只输出 JSON 数组，不要 Markdown 代码块，不要解释，不要省略任何候选。`

const SUMMARY_SYSTEM = `你是一位中文技术编辑，为 AI 基础设施工程师写每日技术速览。
要求准确、具体，不夸大，不编造原文没有的数字或结论；保留关键术语的英文原词。
严格只输出 JSON 数组，不要 Markdown 代码块，不要解释。`

export function resolveModel(ctx, settings) {
  if (settings?.model?.provider && settings?.model?.model) {
    return { provider: settings.model.provider, model: settings.model.model }
  }
  try {
    const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
    if (selection?.provider && selection?.model) {
      return { provider: selection.provider, model: selection.model }
    }
  } catch {
    // fall through
  }
  throw new Error('还没有选择模型：请在「技术速览 → 设置」里选择 provider 和 model')
}

export async function availableModels(ctx) {
  const llm = ctx.get('llm')
  if (!llm) return { providers: [], default: null, unavailable: '当前宿主机没有加载 LLM 服务' }
  const providers = []
  for (const provider of llm.listProviders()) {
    let models = []
    try {
      models = await llm.listModels(provider.id)
    } catch {
      models = []
    }
    providers.push({
      id: provider.id,
      name: provider.name || provider.id,
      models: models.map((model) => ({
        id: model.id,
        name: model.name || model.id,
        description: model.description || '',
        context: model.context?.contextWindow || 0,
      })),
    })
  }
  let fallback = null
  try {
    const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
    if (selection?.provider && selection?.model) {
      fallback = { provider: selection.provider, model: selection.model }
    }
  } catch {
    fallback = null
  }
  return { providers: providers.filter((provider) => provider.models.length > 0), default: fallback }
}

/**
 * One streaming model call. Returns the concatenated text plus usage tokens.
 * The call is bounded by `timeoutMs` and by the caller's signal.
 */
export async function streamText(ctx, options) {
  const llm = ctx.get('llm')
  if (!llm) throw new Error('当前宿主机没有加载 LLM 服务，无法调用模型')
  const { provider, model, system, user, maxTokens = 4000, temperature = 0.2, timeoutMs = 150000, signal } = options
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, Math.max(5000, Number(timeoutMs) || 150000))
  const onAbort = () => controller.abort()
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener?.('abort', onAbort, { once: true })

  const chunks = []
  let usage = null
  try {
    for await (const chunk of llm.stream({
      provider,
      model,
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: user }] }],
      maxTokens,
      temperature,
      signal: controller.signal,
    })) {
      if (chunk.type === 'text-delta' && chunk.text) chunks.push(chunk.text)
      else if (chunk.type === 'usage' && chunk.usage) usage = chunk.usage
      else if (chunk.type === 'finish') {
        const kind = chunk.reason?.kind
        if (kind === 'error') throw new Error(chunk.reason.failure?.message || '模型调用失败')
        if (kind === 'aborted') throw new Error(timedOut ? `模型调用超时（${Math.round(timeoutMs / 1000)} 秒）` : '模型调用已取消')
        if (kind === 'max-tokens') {
          // Truncated output is still parsed below; the caller decides whether it is usable.
        }
      }
    }
  } catch (cause) {
    if (timedOut) throw new Error(`模型调用超时（${Math.round(timeoutMs / 1000)} 秒）`)
    throw cause
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener?.('abort', onAbort)
  }
  return { text: chunks.join(''), usage }
}

/** Pull the first JSON array (or a {results:[...]}-shaped object) out of model text. */
export function extractJson(text) {
  let value = String(text || '').trim()
  if (!value) throw new Error('模型没有返回内容')
  value = value.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
  const start = value.search(/[[{]/)
  if (start < 0) throw new Error('模型返回中没有 JSON')
  const opener = value[start]
  const closer = opener === '[' ? ']' : '}'
  const end = value.lastIndexOf(closer)
  if (end <= start) throw new Error('模型返回的 JSON 不完整')
  let json = value.slice(start, end + 1)
  const attempts = [json, json.replace(/,\s*([}\]])/g, '$1')]
  for (const attempt of attempts) {
    try {
      const parsed = JSON.parse(attempt)
      if (Array.isArray(parsed)) return parsed
      if (parsed && Array.isArray(parsed.results)) return parsed.results
      if (parsed && Array.isArray(parsed.items)) return parsed.items
      if (parsed && Array.isArray(parsed.data)) return parsed.data
    } catch {
      // try the next repair
    }
  }
  throw new Error(`模型返回的 JSON 无法解析：${json.slice(0, 160)}`)
}

function clip(text, limit) {
  const value = typeof text === 'string' ? text.trim() : ''
  return value.length <= limit ? value : `${value.slice(0, limit)}…`
}

function numberIn(value, min, max, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, number))
}

function stringArray(value, limit = 6) {
  if (!Array.isArray(value)) return []
  return value.map((item) => String(item).trim()).filter(Boolean).slice(0, limit)
}

function topicLines(topics) {
  if (topics.length === 0) return '- （用户还没有设置方向，请按 AI 基础设施的通用技术价值打分）'
  return topics
    .map((topic, index) => {
      const keywords = topic.keywords?.length ? `；关键词：${topic.keywords.join('、')}` : ''
      return `${index + 1}. ${topic.name}（权重 ${topic.weight}${keywords}）`
    })
    .join('\n')
}

function candidateLines(candidates) {
  return JSON.stringify(
    candidates.map((item) => ({
      id: item.id,
      title: clip(item.title, 200),
      source: item.sourceName,
      type: item.sourceKind,
      published: (item.publishedAt || '').slice(0, 10),
      summary: clip(item.abstract, 500),
    })),
    null,
    0,
  )
}

export async function rerankCandidates(ctx, { model, topics, candidates, timeoutMs }) {
  const user = `关注方向（权重 1-5，数字越大越重要）：\n${topicLines(topics)}\n\n候选内容（共 ${candidates.length} 条；返回的 id 必须与这里完全一致）：\n${candidateLines(candidates)}\n\n请为每条候选打分，并按下面的 JSON 数组输出，元素数量必须等于候选数量：\n[{"id":"候选 id","score":0到100的整数,"reason":"一句中文理由（不超过40字）","tags":["2到4个主题标签"]}]`
  const { text, usage } = await streamText(ctx, {
    provider: model.provider,
    model: model.model,
    system: RERANK_SYSTEM,
    user,
    maxTokens: 5000,
    temperature: 0.2,
    timeoutMs,
  })
  const raw = extractJson(text)
  const byId = new Map()
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const id = typeof entry.id === 'string' ? entry.id : ''
    if (!id) continue
    byId.set(id, {
      score: numberIn(entry.score, 0, 100, 0),
      reason: clip(String(entry.reason || ''), 120),
      tags: stringArray(entry.tags, 4),
    })
  }
  if (byId.size < Math.max(3, Math.ceil(candidates.length * 0.5))) {
    throw new Error(`模型只返回了 ${byId.size}/${candidates.length} 条评分`)
  }
  return { byId, usage }
}

export async function summarizeItems(ctx, { model, items, timeoutMs }) {
  const user = `为下面每条内容写中文概述，读者是 AI 基础设施工程师。\n${JSON.stringify(
    items.map((item) => ({
      id: item.id,
      title: clip(item.title, 200),
      source: item.sourceName,
      type: item.sourceKind,
      published: (item.publishedAt || '').slice(0, 10),
      summary: clip(item.abstract, 900),
    })),
    null,
    0,
  )}\n\n按下面的 JSON 数组输出，元素数量必须等于内容数量：\n[{"id":"内容 id","summary":"2到3句中文概述","points":["3条要点，每条不超过30字"],"why":"一句推荐理由，说明为什么值得看"}]`
  const { text, usage } = await streamText(ctx, {
    provider: model.provider,
    model: model.model,
    system: SUMMARY_SYSTEM,
    user,
    maxTokens: 4000,
    temperature: 0.3,
    timeoutMs,
  })
  const raw = extractJson(text)
  const byId = new Map()
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const id = typeof entry.id === 'string' ? entry.id : ''
    if (!id) continue
    byId.set(id, {
      summary: clip(String(entry.summary || ''), 600),
      points: stringArray(entry.points, 5),
      why: clip(String(entry.why || ''), 200),
    })
  }
  return { byId, usage }
}
