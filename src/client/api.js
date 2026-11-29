/** Browser → Host JSON API. Every call carries the plugin's API header. */

const BASE = '/dsh-tech-digest/api/'
const HEADERS = { 'x-dsh-digest': '1' }

export class ApiError extends Error {
  constructor(code, message) {
    super(message || code)
    this.name = 'ApiError'
    this.code = code
  }
}

async function request(endpoint, body) {
  const init =
    body === undefined
      ? { method: 'GET', headers: HEADERS }
      : {
          method: 'POST',
          headers: { ...HEADERS, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }
  let response
  try {
    response = await fetch(`${BASE}${endpoint}`, init)
  } catch (cause) {
    throw new ApiError('NETWORK', `无法连接 DSH：${cause?.message ?? cause}`)
  }
  let payload
  try {
    payload = await response.json()
  } catch {
    throw new ApiError('BAD_RESPONSE', `DSH 返回了非 JSON 响应（HTTP ${response.status}）`)
  }
  if (!payload?.ok) throw new ApiError(payload?.error?.code ?? 'UNKNOWN', payload?.error?.message ?? '请求失败')
  return payload.value
}

export const api = {
  status: () => request('status'),
  models: () => request('models'),
  digests: () => request('digests'),
  digest: (id) => request(`digest?id=${encodeURIComponent(id)}`),
  saved: () => request('saved'),
  run: () => request('run', {}),
  read: (id) => request('read', { id }),
  saveSettings: (settings) => request('settings', { settings }),
  saveSources: (sources) => request('sources', { sources }),
  testSource: (source) => request('sources/test', { source }),
  saveTopics: (topics) => request('topics', { topics }),
  saveMd: (payload) => request('save-md', payload),
  removeSaved: (itemId) => request('saved/remove', { itemId }),
}
