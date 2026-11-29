import { useEffect, useRef, useState } from 'react'
import { h } from './h.js'
import { api } from './api.js'
import { CSS } from './styles.js'
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  DigestIcon,
  EditIcon,
  ExternalIcon,
  PlusIcon,
  RefreshIcon,
  SaveIcon,
  SparkIcon,
  TrashIcon,
} from './ui/icons.jsx'

const TABS = [
  { id: 'latest', label: '最新一期' },
  { id: 'history', label: '历史' },
  { id: 'sources', label: '信息源' },
  { id: 'topics', label: '方向' },
  { id: 'saved', label: '已保存' },
  { id: 'settings', label: '设置' },
]

const WEEKDAYS = [
  { id: 1, label: '一' },
  { id: 2, label: '二' },
  { id: 3, label: '三' },
  { id: 4, label: '四' },
  { id: 5, label: '五' },
  { id: 6, label: '六' },
  { id: 7, label: '日' },
]

const SOURCE_TYPES = [
  { id: 'feed', label: 'RSS / Atom' },
  { id: 'github-releases', label: 'GitHub Releases' },
  { id: 'github-trending', label: 'GitHub Trending (搜索)' },
  { id: 'hackernews', label: 'Hacker News' },
  { id: 'modelscope', label: '魔搭社区' },
]

const SOURCE_KINDS = [
  { id: 'blog', label: '博客' },
  { id: 'paper', label: '论文' },
  { id: 'project', label: '项目' },
  { id: 'doc', label: '文档' },
  { id: 'community', label: '社区' },
]

const ZONES = ['Asia/Shanghai', 'Asia/Tokyo', 'Asia/Singapore', 'UTC', 'Europe/London', 'America/Los_Angeles']

function fmtDateTime(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function fmtFull(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function relative(iso) {
  if (!iso) return ''
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return ''
  const delta = time - Date.now()
  const abs = Math.abs(delta)
  const units = [
    [86400_000, '天'],
    [3600_000, '小时'],
    [60_000, '分钟'],
  ]
  for (const [size, name] of units) {
    if (abs >= size) {
      const value = Math.round(abs / size)
      return delta >= 0 ? `${value} ${name}后` : `${value} ${name}前`
    }
  }
  return delta >= 0 ? '即将' : '刚刚'
}

function statusBadge(status) {
  if (status === 'ok') return h('span', { className: 'dstd-badge is-ok' }, '正常')
  if (status === 'partial') return h('span', { className: 'dstd-badge is-warn' }, '部分降级')
  if (status === 'empty') return h('span', { className: 'dstd-badge' }, '无新内容')
  if (status === 'error') return h('span', { className: 'dstd-badge is-error' }, '失败')
  return h('span', { className: 'dstd-badge' }, '未运行')
}

function scoreClass(score) {
  if (score >= 75) return 'is-score'
  return 'is-score'
}

function safeFilename(text) {
  return String(text || '')
    .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90)
}

function EmptyState({ title, text, action }) {
  return h(
    'div',
    { className: 'dstd-empty' },
    h('div', { className: 'dstd-empty-icon' }, h(DigestIcon, { size: 34 })),
    h('div', { className: 'dstd-empty-title' }, title),
    text ? h('div', { className: 'dstd-empty-text' }, text) : null,
    action || null,
  )
}

function Banner({ tone = 'info', title, children, actions }) {
  return h(
    'div',
    { className: `dstd-banner is-${tone}` },
    h('span', { className: 'dstd-banner-icon' }, h(AlertIcon, { size: 15 })),
    h(
      'div',
      { className: 'dstd-banner-body' },
      title ? h('div', { className: 'dstd-banner-title' }, title) : null,
      children ? h('div', null, children) : null,
    ),
    actions ? h('div', { className: 'dstd-banner-actions' }, actions) : null,
  )
}

function Spinner() {
  return h('span', { className: 'dstd-spinner' })
}

export function App() {
  const [status, setStatus] = useState(null)
  const [models, setModels] = useState(null)
  const [digest, setDigest] = useState(null)
  const [savedMap, setSavedMap] = useState({})
  const [index, setIndex] = useState([])
  const [savedList, setSavedList] = useState([])
  const [tab, setTab] = useState('latest')
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [saveTarget, setSaveTarget] = useState(null)
  const [newDigest, setNewDigest] = useState(false)
  const [digestLoading, setDigestLoading] = useState(false)

  const tabRef = useRef(tab)
  tabRef.current = tab
  const digestIdRef = useRef(null)
  const autoSwitchRef = useRef(true)
  const runningRef = useRef(false)
  const aliveRef = useRef(true)
  const statusLoadedRef = useRef(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      if (aliveRef.current && !statusLoadedRef.current) setError('无法连接技术速览 API：请确认插件已启用，并刷新页面重试。')
    }, 10000)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(''), 3200)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    aliveRef.current = true
    let timer = null

    const loadDigest = async (id, markRead) => {
      if (!aliveRef.current) return
      setDigestLoading(true)
      try {
        const payload = await api.digest(id)
        if (!aliveRef.current) return
        setDigest(payload.digest)
        setSavedMap(payload.saved || {})
        digestIdRef.current = id
        setNewDigest(false)
        if (markRead) {
          try {
            await api.read(id)
            window.dispatchEvent(new Event('dstd:read'))
          } catch {
            // read state is cosmetic
          }
        }
      } catch (cause) {
        if (aliveRef.current) setError(cause.message)
      } finally {
        if (aliveRef.current) setDigestLoading(false)
      }
    }

    const tick = async () => {
      try {
        const next = await api.status()
        if (!aliveRef.current) return
        statusLoadedRef.current = true
        setStatus(next)
        if (next.latest?.id) {
          if (next.latest.id !== digestIdRef.current) {
            if (tabRef.current === 'latest' && autoSwitchRef.current) {
              await loadDigest(next.latest.id, next.unread)
            } else {
              setNewDigest(true)
            }
          } else if (next.unread && tabRef.current === 'latest' && digestIdRef.current === next.latest.id) {
            api.read(next.latest.id).catch(() => {})
            window.dispatchEvent(new Event('dstd:read'))
          }
        } else {
          digestIdRef.current = null
          setDigest(null)
        }
        if (runningRef.current && !next.runtime?.running) {
          setToast('本期已生成')
          api.digests().then(setIndex).catch(() => {})
          api.saved().then(setSavedList).catch(() => {})
        }
        runningRef.current = next.runtime?.running === true
      } catch {
        // keep the last good status; a later tick retries
      }
    }

    api.models().then((value) => aliveRef.current && setModels(value)).catch(() => {})
    api.digests().then((value) => aliveRef.current && setIndex(value)).catch(() => {})
    api.saved().then((value) => aliveRef.current && setSavedList(value)).catch(() => {})
    tick()
    timer = setInterval(tick, 4000)

    return () => {
      aliveRef.current = false
      if (timer) clearInterval(timer)
    }
  }, [])

  const runNow = async () => {
    setError('')
    try {
      await api.run()
      setToast('已开始生成，可以离开这个页面')
      runningRef.current = true
      const next = await api.status()
      setStatus(next)
    } catch (cause) {
      if (cause.code === 'MODEL_REQUIRED') {
        setTab('settings')
        setError(cause.message)
      } else if (cause.code === 'RUNNING') {
        setToast('正在生成中')
      } else {
        setError(cause.message)
      }
    }
  }

  const openDigest = async (id, auto = false) => {
    autoSwitchRef.current = auto
    setTab('latest')
    setDigestLoading(true)
    try {
      const payload = await api.digest(id)
      setDigest(payload.digest)
      setSavedMap(payload.saved || {})
      digestIdRef.current = id
      setNewDigest(false)
      await api.read(id)
      window.dispatchEvent(new Event('dstd:read'))
    } catch (cause) {
      setError(cause.message)
    } finally {
      setDigestLoading(false)
    }
  }

  const onSaved = (itemId, result) => {
    setSavedMap((previous) => ({
      ...previous,
      [itemId]: { path: result.path, savedAt: new Date().toISOString(), fullText: result.fullText },
    }))
    api.saved().then(setSavedList).catch(() => {})
    setToast(`已保存到 ${result.path}`)
  }

  const onSettingsSaved = (settings, nextRunAt) => {
    setStatus((previous) =>
      previous ? { ...previous, settings, schedule: { ...previous.schedule, nextRunAt } } : previous,
    )
  }

  const onSourcesSaved = (sources) => {
    setStatus((previous) => (previous ? { ...previous, sources } : previous))
  }

  const onTopicsSaved = (topics) => {
    setStatus((previous) => (previous ? { ...previous, topics } : previous))
  }

  const renderContent = () => {
    if (!status) {
      return h('div', { className: 'dstd-progress' }, h(Spinner), '正在加载…')
    }
    if (tab === 'latest') {
      return h(LatestView, {
        digest,
        savedMap,
        status,
        running: status.runtime?.running === true,
        loading: digestLoading,
        isLatest: !status.latest?.id || digest?.id === status.latest.id,
        onLatest: () => status.latest?.id && openDigest(status.latest.id, true),
        onRun: runNow,
        onSave: (item) => setSaveTarget(item),
      })
    }
    if (tab === 'history') {
      return h(HistoryView, { index, onOpen: openDigest, currentId: digest?.id })
    }
    if (tab === 'sources') {
      return h(SourcesView, { sources: status.sources || [], health: status.health || {}, onSaved: onSourcesSaved })
    }
    if (tab === 'topics') {
      return h(TopicsView, { topics: status.topics || [], onSaved: onTopicsSaved })
    }
    if (tab === 'saved') {
      return h(SavedView, {
        saved: savedList,
        onRemove: async (itemId) => {
          await api.removeSaved(itemId)
          setSavedList((previous) => previous.filter((entry) => entry.itemId !== itemId))
        },
      })
    }
    return h(SettingsView, {
      status,
      models,
      onRun: runNow,
      onSaved: onSettingsSaved,
    })
  }

  const running = status?.runtime?.running === true
  const nextRun = status?.schedule?.nextRunAt
  const scheduleText = status?.schedule?.enabled === false ? '定时已关闭' : status?.schedule?.description || ''

  return h(
    'div',
    { className: 'dstd-root' },
    h('style', null, CSS),
    h(
      'header',
      { className: 'dstd-header' },
      h(
        'div',
        { className: 'dstd-brand' },
        h('span', { className: 'dstd-brand-mark' }, h(DigestIcon, { size: 22 })),
        h(
          'div',
          { className: 'dstd-brand-text' },
          h('div', { className: 'dstd-brand-name' }, '技术速览'),
          h('div', { className: 'dstd-brand-sub' }, scheduleText ? `${scheduleText}${nextRun ? ` · 下次推送 ${fmtDateTime(nextRun)}` : ''}` : '按你的信息源与方向生成'),
        ),
      ),
      h(
        'div',
        { className: 'dstd-header-actions dstd-push' },
        running
          ? h(
              'div',
              { className: 'dstd-run-state' },
              h(Spinner),
              h('span', null, status?.runtime?.message || '正在生成…'),
            )
          : null,
        h(
          'button',
          { className: 'dstd-btn dstd-btn-icon dstd-btn-ghost', title: '刷新', onClick: () => api.status().then(setStatus).catch(() => {}) },
          h(RefreshIcon, { size: 15 }),
        ),
        h(
          'button',
          { className: 'dstd-btn dstd-btn-primary', onClick: runNow, disabled: running },
          running ? h(Spinner) : h(SparkIcon, { size: 15 }),
          running ? '生成中' : '立即生成',
        ),
      ),
    ),
    h(
      'nav',
      { className: 'dstd-tabs' },
      TABS.map((item) =>
        h(
          'button',
          {
            key: item.id,
            className: `dstd-tab${tab === item.id ? ' is-active' : ''}`,
            onClick: async () => {
              if (item.id === 'latest') {
                autoSwitchRef.current = true
                tabRef.current = 'latest'
                setTab('latest')
                const latestId = status?.latest?.id
                if (latestId && latestId !== digestIdRef.current) {
                  await openDigest(latestId, true)
                }
                return
              }
              setTab(item.id)
            },
          },
          item.label,
          item.id === 'latest' && (newDigest || status?.unread) ? h('span', { className: 'dstd-tab-dot' }) : null,
        ),
      ),
    ),
    h(
      'div',
      { className: 'dstd-content' },
      h(
        'div',
        { className: `dstd-inner${tab === 'latest' ? '' : ''}` },
        error
          ? h(Banner, {
              tone: 'error',
              title: '出错了',
              children: error,
              actions: h('button', { className: 'dstd-btn dstd-btn-sm', onClick: () => setError('') }, '关闭'),
            })
          : null,
        renderContent(),
      ),
    ),
    toast ? h('div', { className: 'dstd-toast' }, toast) : null,
    saveTarget
      ? h(SaveDialog, {
          item: saveTarget,
          digest,
          settings: status?.settings,
          onClose: () => setSaveTarget(null),
          onSaved,
        })
      : null,
  )
}

/* ------------------------------------------------------------------ latest */

export function LatestView({ digest, savedMap, status, running, loading, isLatest, onLatest, onRun, onSave }) {
  if (loading && !digest) {
    return h('div', { className: 'dstd-progress' }, h(Spinner), '正在加载本期…')
  }
  if (!digest) {
    return h(EmptyState, {
      title: running ? '正在生成第一期…' : '还没有技术速览',
      text: running
        ? status?.runtime?.message || '正在抓取信息源并让模型精排。'
        : '配置好信息源和方向后，点右上角「立即生成」；之后会按你设定的时间自动更新。',
      action: running ? null : h('button', { className: 'dstd-btn dstd-btn-primary', onClick: onRun }, h(SparkIcon, { size: 15 }), '立即生成'),
    })
  }
  const partiallyDegraded = digest.status === 'partial'
  const errors = [
    digest.stats?.rerankError ? `精排：${digest.stats.rerankError}` : '',
    digest.stats?.summaryError ? `摘要：${digest.stats.summaryError}` : '',
    digest.stats?.sourceErrors?.length ? `${digest.stats.sourceErrors.length} 个信息源抓取失败` : '',
  ].filter(Boolean)
  return h(
    'div',
    null,
    !isLatest
      ? h(Banner, {
          tone: 'info',
          title: '正在查看历史一期',
          children: `最新一期是 ${status.latest?.dateLabel || ''}`,
          actions: h('button', { className: 'dstd-btn dstd-btn-sm', onClick: onLatest }, '回到最新'),
        })
      : null,
    h(
      'div',
      { className: 'dstd-digest-head' },
      h(
        'div',
        null,
        h('div', { className: 'dstd-digest-date' }, digest.dateLabel || digest.createdAt?.slice(0, 10)),
        h(
          'div',
          { className: 'dstd-digest-meta' },
          h('span', null, `生成于 ${fmtDateTime(digest.createdAt)}`),
          h('span', null, '·'),
          h('span', null, `${digest.items.length} 条`),
          h('span', null, '·'),
          h('span', { className: 'dstd-code' }, `${digest.model?.provider}/${digest.model?.model}`),
          statusBadge(digest.status),
        ),
      ),
      h(
        'div',
        { className: 'dstd-digest-actions' },
        h('button', { className: 'dstd-btn dstd-btn-sm', onClick: onRun, disabled: running }, h(RefreshIcon, { size: 14 }), '重新生成'),
      ),
    ),
    partiallyDegraded && errors.length
      ? h(Banner, { tone: 'warn', title: '这次生成有降级', children: errors.join('；') })
      : null,
    digest.items.map((item) => h(DigestItem, { key: item.id, item, saved: savedMap[item.id], digestId: digest.id, onSave })),
    h(
      'div',
      { className: 'dstd-hint', style: { marginTop: '14px' } },
      `候选 ${digest.stats?.candidates ?? '—'} 条，去重 ${digest.stats?.deduped ?? '—'} 条，选中 ${digest.items.length} 条。`,
    ),
  )
}

function DigestItem({ item, saved, onSave }) {
  return h(
    'article',
    { className: 'dstd-item' },
    h(
      'div',
      { className: 'dstd-item-top' },
      h('span', { className: `dstd-badge ${scoreClass(item.score)}` }, `${item.score} 分`),
      h('span', { className: 'dstd-badge' }, item.sourceName),
      h('span', { className: 'dstd-badge' }, SOURCE_KINDS.find((kind) => kind.id === item.sourceKind)?.label || '内容'),
      item.publishedAt ? h('span', { className: 'dstd-badge' }, fmtDateTime(item.publishedAt)) : null,
    ),
    h('h3', { className: 'dstd-item-title' }, h('a', { href: item.url, target: '_blank', rel: 'noreferrer' }, item.title)),
    item.reason ? h('div', { className: 'dstd-item-meta' }, h('span', null, `推荐理由：${item.reason}`)) : null,
    h('p', { className: 'dstd-item-summary' }, item.summary || item.abstract),
    item.points?.length
      ? h('ul', { className: 'dstd-points' }, item.points.map((point, position) => h('li', { key: position }, point)))
      : null,
    item.why ? h('div', { className: 'dstd-why' }, item.why) : null,
    h(
      'div',
      { className: 'dstd-item-foot' },
      h('div', { className: 'dstd-item-tags' }, (item.tags || []).map((tag) => h('span', { key: tag, className: 'dstd-tag' }, tag))),
      h(
        'div',
        { className: 'dstd-item-actions' },
        saved
          ? h(
              'span',
              { className: 'dstd-saved-note', title: saved.path },
              h(CheckIcon, { size: 13 }),
              h('span', null, saved.fullText ? '已保存全文' : '已保存摘要'),
            )
          : null,
        h('a', { className: 'dstd-btn dstd-btn-sm dstd-btn-ghost', href: item.url, target: '_blank', rel: 'noreferrer' }, h(ExternalIcon, { size: 13 }), '原文'),
        h('button', { className: 'dstd-btn dstd-btn-sm', onClick: () => onSave(item) }, h(SaveIcon, { size: 13 }), saved ? '另存为 md' : '存为 md'),
      ),
    ),
  )
}

/* ----------------------------------------------------------------- history */

export function HistoryView({ index, onOpen, currentId }) {
  if (!index.length) {
    return h(EmptyState, { title: '还没有历史记录', text: '每次生成都会在这里留下一条记录。' })
  }
  return h(
    'div',
    null,
    h('div', { className: 'dstd-section-head' }, h('div', { className: 'dstd-section-title' }, '历史'), h('div', { className: 'dstd-section-sub' }, `${index.length} 期`)),
    index.map((entry) =>
      h(
        'button',
        {
          key: entry.id,
          className: 'dstd-row is-button',
          style: currentId === entry.id ? { borderColor: 'var(--dstd-accent)' } : null,
          onClick: () => onOpen(entry.id),
        },
        h(
          'div',
          { className: 'dstd-row-main' },
          h('div', { className: 'dstd-row-title' }, `${entry.dateLabel || entry.createdAt?.slice(0, 10)} · ${entry.itemCount} 条`),
          h('div', { className: 'dstd-row-sub' }, `${fmtFull(entry.createdAt)} · ${entry.model?.provider || ''}/${entry.model?.model || ''}`),
        ),
        statusBadge(entry.status),
        h('span', { className: 'dstd-btn dstd-btn-sm dstd-btn-ghost' }, '查看'),
      ),
    ),
  )
}

/* ----------------------------------------------------------------- sources */

export function SourcesView({ sources, health, onSaved }) {
  const [draft, setDraft] = useState(sources)
  const [editing, setEditing] = useState(null)
  const [testing, setTesting] = useState('')
  const [testResults, setTestResults] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const dirty = JSON.stringify(draft) !== JSON.stringify(sources)

  const update = (id, patch) => setDraft((previous) => previous.map((source) => (source.id === id ? { ...source, ...patch } : source)))

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const saved = await api.saveSources(draft)
      onSaved(saved.sources)
      setDraft(saved.sources)
    } catch (cause) {
      setError(cause.message)
    } finally {
      setSaving(false)
    }
  }

  const test = async (source) => {
    setTesting(source.id)
    setTestResults((previous) => ({ ...previous, [source.id]: null }))
    try {
      const result = await api.testSource(source)
      setTestResults((previous) => ({ ...previous, [source.id]: { ok: true, ...result } }))
    } catch (cause) {
      setTestResults((previous) => ({ ...previous, [source.id]: { ok: false, error: cause.message } }))
    } finally {
      setTesting('')
    }
  }

  const remove = (source) => {
    if (!window.confirm(`删除信息源「${source.name}」？保存后生效。`)) return
    setDraft((previous) => previous.filter((entry) => entry.id !== source.id))
  }

  return h(
    'div',
    null,
    h(
      'div',
      { className: 'dstd-section-head' },
      h('div', { className: 'dstd-section-title' }, '信息源'),
      h('div', { className: 'dstd-section-sub' }, `${draft.filter((source) => source.enabled).length}/${draft.length} 个已启用`),
      h(
        'div',
        { className: 'dstd-section-tools' },
        h(
          'button',
          { className: 'dstd-btn dstd-btn-sm', onClick: () => setEditing({ name: '', type: 'feed', kind: 'blog', url: '', weight: 1, enabled: true }) },
          h(PlusIcon, { size: 14 }),
          '添加',
        ),
        h('button', { className: 'dstd-btn dstd-btn-sm dstd-btn-primary', onClick: save, disabled: saving || !dirty }, saving ? h(Spinner) : h(CheckIcon, { size: 14 }), '保存'),
      ),
    ),
    error ? h(Banner, { tone: 'error', title: '保存失败', children: error }) : null,
    dirty ? h('div', { className: 'dstd-hint', style: { marginBottom: '10px' } }, '有未保存的改动。') : null,
    draft.map((source) => {
      const result = testResults[source.id]
      const healthEntry = health[source.id]
      return h(
        'div',
        { key: source.id, className: 'dstd-src-row' },
        h('input', {
          type: 'checkbox',
          checked: source.enabled !== false,
          onChange: (event) => update(source.id, { enabled: event.target.checked }),
          title: source.enabled !== false ? '已启用' : '已停用',
        }),
        h(
          'div',
          { className: 'dstd-src-name', title: source.name },
          h('span', { className: `dstd-dot ${healthEntry ? (healthEntry.ok ? 'is-ok' : 'is-error') : ''}` }),
          h('span', null, source.name),
        ),
        h('div', { className: 'dstd-src-url', title: source.url }, source.url),
        h('div', { className: 'dstd-src-health', title: healthEntry?.message || '' }, healthEntry ? (healthEntry.ok ? `${healthEntry.count} 条` : '抓取失败') : '未运行'),
        h('input', {
          className: 'dstd-input dstd-weight',
          type: 'number',
          min: 0.5,
          max: 5,
          step: 0.1,
          value: source.weight,
          onChange: (event) => update(source.id, { weight: Number(event.target.value) || 1 }),
          title: '权重',
        }),
        h(
          'div',
          { className: 'dstd-inline' },
          h('span', { className: 'dstd-type-pill' }, SOURCE_TYPES.find((type) => type.id === source.type)?.label || source.type),
          h(
            'button',
            { className: 'dstd-btn dstd-btn-sm dstd-btn-ghost', onClick: () => test(source), disabled: testing === source.id, title: '现在抓取一次' },
            testing === source.id ? h(Spinner) : h(RefreshIcon, { size: 13 }),
          ),
          h('button', { className: 'dstd-btn dstd-btn-sm dstd-btn-ghost', onClick: () => setEditing(source), title: '编辑' }, h(EditIcon, { size: 13 })),
          h('button', { className: 'dstd-btn dstd-btn-sm dstd-btn-ghost dstd-btn-danger', onClick: () => remove(source), title: '删除' }, h(TrashIcon, { size: 13 })),
        ),
        result
          ? h(
              'div',
              { style: { gridColumn: '1 / -1' }, className: result.ok ? 'dstd-hint' : 'dstd-hint dstd-danger' },
              result.ok
                ? `抓取成功：${result.count} 条，${result.ms} ms${result.sample?.[0] ? ` · 例：${result.sample[0].title}` : ''}`
                : `抓取失败：${result.error}`,
            )
          : null,
      )
    }),
    editing
      ? h(SourceEditor, {
          source: editing,
          onClose: () => setEditing(null),
          onCommit: (source) => {
            setDraft((previous) => {
              const exists = previous.some((entry) => entry.id === source.id)
              return exists ? previous.map((entry) => (entry.id === source.id ? source : entry)) : [...previous, source]
            })
            setEditing(null)
          },
        })
      : null,
  )
}

function SourceEditor({ source, onClose, onCommit }) {
  const [draft, setDraft] = useState(source)
  useEffect(() => setDraft(source), [source])
  const isNew = !source.id
  return h(
    'div',
    { className: 'dstd-modal-backdrop', onClick: (event) => event.target === event.currentTarget && onClose() },
    h(
      'div',
      { className: 'dstd-modal' },
      h('div', { className: 'dstd-modal-head' }, h('div', { className: 'dstd-modal-title' }, isNew ? '添加信息源' : '编辑信息源'), h('button', { className: 'dstd-btn dstd-btn-sm dstd-btn-ghost dstd-modal-close', onClick: onClose }, '关闭')),
      h(
        'div',
        { className: 'dstd-modal-body' },
        h(
          'div',
          { className: 'dstd-field' },
          h('label', { className: 'dstd-label' }, '名称'),
          h('input', { className: 'dstd-input', value: draft.name, onChange: (event) => setDraft({ ...draft, name: event.target.value }), placeholder: '例如 vLLM Blog' }),
        ),
        h(
          'div',
          { className: 'dstd-grid' },
          h(
            'div',
            { className: 'dstd-field' },
            h('label', { className: 'dstd-label' }, '类型'),
            h(
              'select',
              { className: 'dstd-select', value: draft.type, onChange: (event) => setDraft({ ...draft, type: event.target.value }) },
              SOURCE_TYPES.map((type) => h('option', { key: type.id, value: type.id }, type.label)),
            ),
          ),
          h(
            'div',
            { className: 'dstd-field' },
            h('label', { className: 'dstd-label' }, '内容类型'),
            h(
              'select',
              { className: 'dstd-select', value: draft.kind, onChange: (event) => setDraft({ ...draft, kind: event.target.value }) },
              SOURCE_KINDS.map((kind) => h('option', { key: kind.id, value: kind.id }, kind.label)),
            ),
          ),
        ),
        h(
          'div',
          { className: 'dstd-field' },
          h('label', { className: 'dstd-label' }, 'URL'),
          h('input', { className: 'dstd-input', value: draft.url, onChange: (event) => setDraft({ ...draft, url: event.target.value }), placeholder: 'https://…' }),
          h(
            'div',
            { className: 'dstd-hint' },
            draft.type === 'feed'
              ? 'RSS / Atom 地址；arXiv 用它的 Atom API 地址即可。'
              : draft.type === 'github-releases'
                ? '仓库地址或 GitHub API releases 地址。'
                : draft.type === 'github-trending'
                  ? '使用 GitHub 搜索 API（{date} 会替换成 7 天前的日期）。'
                  : draft.type === 'hackernews'
                    ? '默认使用 HN Algolia 首页接口。'
                    : '魔搭社区文章接口。',
          ),
        ),
        h(
          'div',
          { className: 'dstd-field' },
          h('label', { className: 'dstd-label' }, '权重'),
          h('input', { className: 'dstd-input', type: 'number', min: 0.5, max: 5, step: 0.1, value: draft.weight, onChange: (event) => setDraft({ ...draft, weight: Number(event.target.value) || 1 }) }),
          h('div', { className: 'dstd-hint' }, '0.5–5；只影响预筛，最终排序由模型决定。'),
        ),
      ),
      h(
        'div',
        { className: 'dstd-modal-foot' },
        h(
          'button',
          {
            className: 'dstd-btn',
            onClick: () => {
              const id = `src_${Math.random().toString(36).slice(2, 10)}`
              onCommit({ ...draft, id: draft.id || id, enabled: draft.enabled !== false })
            },
            disabled: !draft.name.trim() || !draft.url.trim(),
          },
          h(CheckIcon, { size: 14 }),
          '确定',
        ),
        h('button', { className: 'dstd-btn dstd-btn-ghost', onClick: onClose }, '取消'),
      ),
    ),
  )
}

/* ------------------------------------------------------------------ topics */

export function TopicsView({ topics, onSaved }) {
  const [draft, setDraft] = useState(topics)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const dirty = JSON.stringify(draft) !== JSON.stringify(topics)

  const update = (id, patch) => setDraft((previous) => previous.map((topic) => (topic.id === id ? { ...topic, ...patch } : topic)))

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const saved = await api.saveTopics(draft)
      onSaved(saved.topics)
      setDraft(saved.topics)
    } catch (cause) {
      setError(cause.message)
    } finally {
      setSaving(false)
    }
  }

  return h(
    'div',
    null,
    h(
      'div',
      { className: 'dstd-section-head' },
      h('div', { className: 'dstd-section-title' }, '关注方向'),
      h('div', { className: 'dstd-section-sub' }, '模型按这些方向给候选打分'),
      h(
        'div',
        { className: 'dstd-section-tools' },
        h('button', { className: 'dstd-btn dstd-btn-sm', onClick: () => setDraft([...draft, { id: `tp_${Math.random().toString(36).slice(2, 10)}`, name: '', weight: 2, keywords: [] }]) }, h(PlusIcon, { size: 14 }), '添加'),
        h('button', { className: 'dstd-btn dstd-btn-sm dstd-btn-primary', onClick: save, disabled: saving || !dirty }, saving ? h(Spinner) : h(CheckIcon, { size: 14 }), '保存'),
      ),
    ),
    error ? h(Banner, { tone: 'error', title: '保存失败', children: error }) : null,
    h(
      'div',
      { className: 'dstd-topic-grid' },
      draft.map((topic) =>
        h(
          'div',
          { key: topic.id, className: 'dstd-topic' },
          h(
            'div',
            { className: 'dstd-topic-head' },
            h('input', { className: 'dstd-input', value: topic.name, placeholder: '方向名称，例如 推理引擎与部署', onChange: (event) => update(topic.id, { name: event.target.value }) }),
            h(
              'select',
              { className: 'dstd-select dstd-weight-select', value: topic.weight, onChange: (event) => update(topic.id, { weight: Number(event.target.value) }) },
              [1, 2, 3, 4, 5].map((weight) => h('option', { key: weight, value: weight }, `权重 ${weight}`)),
            ),
          ),
          h('input', {
            className: 'dstd-input',
            value: (topic.keywords || []).join(', '),
            placeholder: '关键词，用逗号分隔（可留空）',
            onChange: (event) =>
              update(topic.id, {
                keywords: event.target.value
                  .split(/[,，]/)
                  .map((word) => word.trim())
                  .filter(Boolean),
              }),
          }),
          h(
            'div',
            { className: 'dstd-topic-foot' },
            h('span', { className: 'dstd-hint' }, '关键词用于预筛；模型会读方向名和权重。'),
            h('button', { className: 'dstd-btn dstd-btn-sm dstd-btn-ghost dstd-btn-danger dstd-push', onClick: () => setDraft(draft.filter((entry) => entry.id !== topic.id)) }, h(TrashIcon, { size: 13 }), '删除'),
          ),
        ),
      ),
    ),
    draft.length === 0 ? h(EmptyState, { title: '还没有方向', text: '至少加一个方向，模型才有评分依据。' }) : null,
  )
}

/* ------------------------------------------------------------------- saved */

export function SavedView({ saved, onRemove }) {
  if (!saved.length) {
    return h(EmptyState, { title: '还没有保存的内容', text: '在「最新一期」里点「存为 md」，文件会写到你指定的本地目录。' })
  }
  return h(
    'div',
    null,
    h('div', { className: 'dstd-section-head' }, h('div', { className: 'dstd-section-title' }, '已保存'), h('div', { className: 'dstd-section-sub' }, `${saved.length} 个文件`)),
    saved.map((entry) =>
      h(
        'div',
        { key: entry.itemId, className: 'dstd-row' },
        h(
          'div',
          { className: 'dstd-row-main' },
          h('div', { className: 'dstd-row-title' }, entry.title || entry.path),
          h('div', { className: 'dstd-row-sub dstd-code' }, entry.path),
          h(
            'div',
            { className: 'dstd-row-sub' },
            `${fmtFull(entry.savedAt)} · ${entry.bytes ? `${Math.round(entry.bytes / 1024)} KB` : ''} · ${entry.fullText ? '全文' : '摘要'}`,
          ),
        ),
        h(
          'div',
          { className: 'dstd-row-actions' },
          h(
            'button',
            {
              className: 'dstd-btn dstd-btn-sm dstd-btn-ghost',
              onClick: () => { const pending = navigator.clipboard?.writeText(entry.path); pending?.catch(() => {}) },
              title: '复制路径',
            },
            h(CopyIcon, { size: 13 }),
          ),
          h(
            'button',
            { className: 'dstd-btn dstd-btn-sm dstd-btn-ghost dstd-btn-danger', onClick: () => onRemove(entry.itemId), title: '从记录里移除（不删除文件）' },
            h(TrashIcon, { size: 13 }),
          ),
        ),
      ),
    ),
  )
}

/* ---------------------------------------------------------------- settings */

export function SettingsView({ status, models, onRun, onSaved }) {
  const [draft, setDraft] = useState(status.settings)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  const dirty = JSON.stringify(draft) !== JSON.stringify(status.settings)
  const provider = models?.providers?.find((entry) => entry.id === draft.model.provider) || null
  const defaultModel = models?.default

  const setSchedule = (patch) => setDraft({ ...draft, schedule: { ...draft.schedule, ...patch } })

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const result = await api.saveSettings(draft)
      setDraft(result.settings)
      onSaved(result.settings, result.nextRunAt)
      setSaved(true)
    } catch (cause) {
      setError(cause.message)
    } finally {
      setSaving(false)
    }
  }

  return h(
    'div',
    null,
    h(
      'div',
      { className: 'dstd-section-head' },
      h('div', { className: 'dstd-section-title' }, '设置'),
      h(
        'div',
        { className: 'dstd-section-tools' },
        saved && !dirty ? h('span', { className: 'dstd-hint' }, '已保存') : null,
        h('button', { className: 'dstd-btn dstd-btn-sm dstd-btn-primary', onClick: save, disabled: saving || !dirty }, saving ? h(Spinner) : h(CheckIcon, { size: 14 }), '保存设置'),
      ),
    ),
    error ? h(Banner, { tone: 'error', title: '保存失败', children: error }) : null,
    h(
      'div',
      { className: 'dstd-grid' },
      h(
        'section',
        { className: 'dstd-panel' },
        h('h4', { className: 'dstd-panel-title' }, '模型'),
        h('p', { className: 'dstd-panel-desc' }, '用于精排和写中文概述；默认跟随 DSH 的默认模型。'),
        h(
          'div',
          { className: 'dstd-field', style: { marginBottom: '10px' } },
          h('label', { className: 'dstd-label' }, 'Provider'),
          h(
            'select',
            {
              className: 'dstd-select',
              value: draft.model.provider,
              onChange: (event) => {
                const nextProvider = event.target.value
                const firstModel = models?.providers?.find((entry) => entry.id === nextProvider)?.models?.[0]?.id || ''
                setDraft({ ...draft, model: { provider: nextProvider, model: firstModel } })
              },
            },
            h('option', { value: '' }, defaultModel ? `默认（${defaultModel.provider}）` : '默认'),
            (models?.providers || []).map((entry) => h('option', { key: entry.id, value: entry.id }, entry.name || entry.id)),
          ),
        ),
        h(
          'div',
          { className: 'dstd-field' },
          h('label', { className: 'dstd-label' }, 'Model'),
          h(
            'select',
            {
              className: 'dstd-select',
              value: draft.model.model,
              disabled: !provider,
              onChange: (event) => setDraft({ ...draft, model: { ...draft.model, model: event.target.value } }),
            },
            !provider ? h('option', { value: '' }, defaultModel ? `默认（${defaultModel.model}）` : '先选 Provider') : null,
            (provider?.models || []).map((entry) => h('option', { key: entry.id, value: entry.id }, entry.name || entry.id)),
          ),
        ),
      ),
      h(
        'section',
        { className: 'dstd-panel' },
        h('h4', { className: 'dstd-panel-title' }, '定时'),
        h('p', { className: 'dstd-panel-desc' }, '到点后后台生成；DSH 没开时，下次启动补跑最近一次。'),
        h(
          'label',
          { className: 'dstd-check', style: { marginBottom: '10px' } },
          h('input', { type: 'checkbox', checked: draft.schedule.enabled !== false, onChange: (event) => setSchedule({ enabled: event.target.checked }) }),
          '启用定时生成',
        ),
        h(
          'div',
          { className: 'dstd-grid' },
          h(
            'div',
            { className: 'dstd-field' },
            h('label', { className: 'dstd-label' }, '周期'),
            h(
              'select',
              { className: 'dstd-select', value: draft.schedule.cadence, onChange: (event) => setSchedule({ cadence: event.target.value }) },
              h('option', { value: 'daily' }, '每天'),
              h('option', { value: 'weekdays' }, '工作日'),
              h('option', { value: 'weekly' }, '每周指定几天'),
            ),
          ),
          h(
            'div',
            { className: 'dstd-field' },
            h('label', { className: 'dstd-label' }, '时间'),
            h('input', { className: 'dstd-input', type: 'time', value: draft.schedule.time, onChange: (event) => setSchedule({ time: event.target.value }) }),
          ),
        ),
        draft.schedule.cadence === 'weekly'
          ? h(
              'div',
              { className: 'dstd-field', style: { marginTop: '10px' } },
              h('label', { className: 'dstd-label' }, '星期'),
              h(
                'div',
                { className: 'dstd-weekdays' },
                WEEKDAYS.map((day) =>
                  h(
                    'label',
                    { key: day.id, className: 'dstd-check' },
                    h('input', {
                      type: 'checkbox',
                      checked: (draft.schedule.weekdays || []).includes(day.id),
                      onChange: (event) => {
                        const current = new Set(draft.schedule.weekdays || [])
                        if (event.target.checked) current.add(day.id)
                        else current.delete(day.id)
                        setSchedule({ weekdays: [...current].sort((left, right) => left - right) })
                      },
                    }),
                    day.label,
                  ),
                ),
              ),
            )
          : null,
        h(
          'div',
          { className: 'dstd-field', style: { marginTop: '10px' } },
          h('label', { className: 'dstd-label' }, '时区'),
          h('input', {
            className: 'dstd-input',
            list: 'dstd-zones',
            value: draft.schedule.timeZone,
            onChange: (event) => setSchedule({ timeZone: event.target.value }),
          }),
          h('datalist', { id: 'dstd-zones' }, ZONES.map((zone) => h('option', { key: zone, value: zone }))),
        ),
      ),
      h(
        'section',
        { className: 'dstd-panel' },
        h('h4', { className: 'dstd-panel-title' }, '生成'),
        h(
          'div',
          { className: 'dstd-grid' },
          h(
            'div',
            { className: 'dstd-field' },
            h('label', { className: 'dstd-label' }, '每期条数'),
            h('input', { className: 'dstd-input', type: 'number', min: 3, max: 20, value: draft.maxItems, onChange: (event) => setDraft({ ...draft, maxItems: Number(event.target.value) || 10 }) }),
          ),
          h(
            'div',
            { className: 'dstd-field' },
            h('label', { className: 'dstd-label' }, '单源最多'),
            h('input', { className: 'dstd-input', type: 'number', min: 1, max: 10, value: draft.perSourceCap, onChange: (event) => setDraft({ ...draft, perSourceCap: Number(event.target.value) || 3 }) }),
          ),
          h(
            'div',
            { className: 'dstd-field' },
            h('label', { className: 'dstd-label' }, '送模型候选数'),
            h('input', { className: 'dstd-input', type: 'number', min: 10, max: 80, value: draft.maxCandidates, onChange: (event) => setDraft({ ...draft, maxCandidates: Number(event.target.value) || 36 }) }),
          ),
          h(
            'div',
            { className: 'dstd-field' },
            h('label', { className: 'dstd-label' }, '时效窗口（天）'),
            h('input', { className: 'dstd-input', type: 'number', min: 1, max: 60, value: draft.freshnessDays, onChange: (event) => setDraft({ ...draft, freshnessDays: Number(event.target.value) || 14 }) }),
          ),
          h(
            'div',
            { className: 'dstd-field' },
            h('label', { className: 'dstd-label' }, '模型超时（秒）'),
            h('input', {
              className: 'dstd-input',
              type: 'number',
              min: 30,
              max: 600,
              value: Math.round(draft.modelTimeoutMs / 1000),
              onChange: (event) => setDraft({ ...draft, modelTimeoutMs: (Number(event.target.value) || 150) * 1000 }),
            }),
          ),
        ),
      ),
      h(
        'section',
        { className: 'dstd-panel' },
        h('h4', { className: 'dstd-panel-title' }, '保存目录'),
        h('p', { className: 'dstd-panel-desc' }, '清洗后的 Markdown 写到这里；每条可以在保存时临时改文件名和目录。'),
        h('input', { className: 'dstd-input', value: draft.saveDir, onChange: (event) => setDraft({ ...draft, saveDir: event.target.value }), placeholder: '~/dsh-digest' }),
        h('div', { className: 'dstd-hint', style: { marginTop: '6px' } }, '使用绝对路径，或 ~ 开头的路径。'),
      ),
      h(
        'section',
        { className: 'dstd-panel' },
        h('h4', { className: 'dstd-panel-title' }, '运行状态'),
        h(
          'dl',
          { className: 'dstd-kv' },
          h('dt', null, '下次推送'),
          h('dd', { title: status.schedule.nextRunAt || '' }, status.schedule.nextRunAt ? `${fmtFull(status.schedule.nextRunAt)}（${relative(status.schedule.nextRunAt)}）` : '未安排'),
          h('dt', null, '上次运行'),
          h('dd', null, status.schedule.lastRunAt ? fmtFull(status.schedule.lastRunAt) : '—'),
          h('dt', null, '上次结果'),
          h('dd', null, statusBadge(status.schedule.lastStatus)),
          h('dt', null, '数据目录'),
          h('dd', { className: 'dstd-code', title: status.dataDir }, status.dataDir),
          h('dt', null, '已保存'),
          h('dd', null, `${status.savedCount} 个文件`),
        ),
        status.schedule.lastError
          ? h(
              'div',
              { className: 'dstd-banner is-warn', style: { marginTop: '12px', marginBottom: 0 } },
              h('span', { className: 'dstd-banner-icon' }, h(AlertIcon, { size: 15 })),
              h('div', { className: 'dstd-banner-body' }, status.schedule.lastError),
            )
          : null,
        h(
          'div',
          { className: 'dstd-inline', style: { marginTop: '12px' } },
          h('button', { className: 'dstd-btn dstd-btn-sm', onClick: onRun, disabled: status.runtime?.running }, h(SparkIcon, { size: 14 }), '立即生成'),
        ),
      ),
    ),
  )
}

/* -------------------------------------------------------------- save dialog */

export function SaveDialog({ item, digest, settings, onClose, onSaved }) {
  const [filename, setFilename] = useState(safeFilename(`${digest?.dateLabel || new Date().toISOString().slice(0, 10)}-${item.title}`))
  const [dir, setDir] = useState(settings?.saveDir || '')
  const [force, setForce] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const submit = async (overwrite = false) => {
    setSaving(true)
    setError('')
    setConflict(false)
    try {
      const saved = await api.saveMd({ digestId: digest.id, itemId: item.id, filename, dir, force: overwrite || force })
      setResult(saved)
      onSaved(item.id, saved)
    } catch (cause) {
      if (cause.code === 'FILE_EXISTS') setConflict(true)
      else setError(cause.message)
    } finally {
      setSaving(false)
    }
  }

  return h(
    'div',
    { className: 'dstd-modal-backdrop', onClick: (event) => event.target === event.currentTarget && onClose() },
    h(
      'div',
      { className: 'dstd-modal' },
      h(
        'div',
        { className: 'dstd-modal-head' },
        h('div', { className: 'dstd-modal-title' }, result ? '已保存' : '存为 Markdown'),
        h('button', { className: 'dstd-btn dstd-btn-sm dstd-btn-ghost dstd-modal-close', onClick: onClose }, '关闭'),
      ),
      h(
        'div',
        { className: 'dstd-modal-body' },
        result
          ? h(
              'div',
              null,
              h('div', { className: 'dstd-inline', style: { marginBottom: '8px' } }, h(CheckIcon, { size: 16 }), h('span', null, result.fullText ? '已保存全文' : '未抓取到全文，已保存摘要和原文链接')),
              h('div', { className: 'dstd-code dstd-secondary', style: { wordBreak: 'break-all' } }, result.path),
              result.warning ? h('div', { className: 'dstd-hint', style: { marginTop: '8px' } }, `抓取提示：${result.warning}`) : null,
            )
          : h(
              'div',
              null,
              h('div', { className: 'dstd-hint', style: { marginBottom: '12px' } }, `《${item.title}》`),
              h(
                'div',
                { className: 'dstd-field' },
                h('label', { className: 'dstd-label' }, '保存目录'),
                h('input', { className: 'dstd-input', value: dir, onChange: (event) => setDir(event.target.value) }),
              ),
              h(
                'div',
                { className: 'dstd-field', style: { marginTop: '12px' } },
                h('label', { className: 'dstd-label' }, '文件名'),
                h('input', {
                  className: 'dstd-input',
                  value: filename,
                  onChange: (event) => setFilename(event.target.value),
                  onKeyDown: (event) => event.key === 'Enter' && submit(false),
                }),
                h('div', { className: 'dstd-hint' }, '会自动补 .md；重名时会询问是否覆盖。'),
              ),
              h('div', { className: 'dstd-hint', style: { marginTop: '10px' } }, '用 Readability + Turndown 清洗全文，不经过模型；标签和概述来自本期的生成结果。'),
            ),
        error ? h(Banner, { tone: 'error', title: '保存失败', children: error }) : null,
        conflict
          ? h(Banner, {
              tone: 'warn',
              title: '同名文件已存在',
              children: '换个文件名，或覆盖原文件。',
              actions: h('button', { className: 'dstd-btn dstd-btn-sm dstd-btn-danger', onClick: () => submit(true) }, '覆盖保存'),
            })
          : null,
      ),
      h(
        'div',
        { className: 'dstd-modal-foot' },
        result
          ? h('button', { className: 'dstd-btn dstd-btn-primary', onClick: onClose }, '完成')
          : h(
              'button',
              { className: 'dstd-btn dstd-btn-primary', onClick: () => submit(false), disabled: saving || !filename.trim() || !dir.trim() },
              saving ? h(Spinner) : h(SaveIcon, { size: 14 }),
              saving ? '保存中…' : '保存',
            ),
        result ? null : h('button', { className: 'dstd-btn dstd-btn-ghost', onClick: onClose }, '取消'),
      ),
    ),
  )
}
