/**
 * Full-text extraction and Markdown writing.
 *
 * Conversion is deterministic: Readability finds the article body, a small
 * absolutiser fixes relative links, and Turndown (GFM) emits Markdown. The
 * model is never asked to rewrite the article body; its Chinese digest text
 * only appears in the frontmatter.
 */
import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'
import TurndownService from 'turndown'
import { gfm } from 'turndown-plugin-gfm'
import { mkdir, rename, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, isAbsolute, join, resolve, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fetchText, fetchJson, textOfHtml } from './sources.js'

export class SaveError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'SaveError'
    this.code = code
  }
}

const turndown = new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  emDelimiter: '*',
  strongDelimiter: '**',
})
turndown.use(gfm)
turndown.remove(['script', 'style', 'noscript'])

export function expandHome(value) {
  const text = String(value || '').trim()
  if (!text) return ''
  if (text === '~') return homedir()
  if (text.startsWith(`~${sep}`) || text.startsWith('~/')) return join(homedir(), text.slice(2))
  return text
}

export function sanitizeFilename(name, fallbackTitle = '') {
  let value = String(name || '').trim().replace(/\.md$/i, '')
  value = value
    .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .replace(/\s+$/, '')
    .slice(0, 120)
  if (!value) {
    value = String(fallbackTitle || '')
      .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100)
  }
  if (!value) value = `digest-${new Date().toISOString().slice(0, 10)}`
  return `${value}.md`
}

function absolutizeHtml(html, baseUrl) {
  try {
    const { document } = parseHTML(`<div id="abs-root">${html}</div>`)
    const root = document.getElementById('abs-root')
    for (const anchor of root.querySelectorAll('a[href]')) {
      const href = anchor.getAttribute('href')
      if (href && !href.startsWith('#') && !/^[a-z][a-z0-9+.-]*:/i.test(href)) {
        try {
          anchor.setAttribute('href', new URL(href, baseUrl).toString())
        } catch {
          // keep the original href
        }
      }
    }
    for (const image of root.querySelectorAll('img[src]')) {
      const src = image.getAttribute('src')
      if (src && !/^[a-z][a-z0-9+.-]*:/i.test(src) && !src.startsWith('data:')) {
        try {
          image.setAttribute('src', new URL(src, baseUrl).toString())
        } catch {
          // keep the original src
        }
      }
      image.removeAttribute('srcset')
    }
    for (const image of root.querySelectorAll('img')) {
      image.removeAttribute('loading')
      image.removeAttribute('decoding')
    }
    return root.innerHTML
  } catch {
    return html
  }
}

function readableArticle(html, url) {
  const { document } = parseHTML(html)
  try {
    document.documentURI = url
  } catch {
    // linkedom may expose a read-only documentURI; Readability still works without it
  }
  for (const selector of ['script', 'style', 'noscript', 'nav', 'header', 'footer', 'aside', 'form', 'iframe']) {
    for (const element of document.querySelectorAll(selector)) element.remove()
  }
  let article = null
  try {
    article = new Readability(document, { charThreshold: 120, keepClasses: false }).parse()
  } catch {
    article = null
  }
  if (!article || !article.content) return null
  const text = String(article.textContent || '').replace(/\s+/g, ' ').trim()
  return {
    title: String(article.title || '').trim(),
    html: absolutizeHtml(article.content, url),
    text,
  }
}

function htmlToMarkdown(html, url) {
  const absolute = absolutizeHtml(html, url)
  return turndown
    .turndown(absolute)
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function frontmatterValue(value) {
  return JSON.stringify(String(value ?? ''))
}

function yamlList(values) {
  if (!Array.isArray(values) || values.length === 0) return '[]'
  return `\n${values.map((value) => `  - ${frontmatterValue(value)}`).join('\n')}`
}

export function buildFrontmatter(item, { fullText }) {
  const tags = Array.isArray(item.tags) ? item.tags : []
  const points = Array.isArray(item.points) ? item.points : []
  return [
    '---',
    `title: ${frontmatterValue(item.title)}`,
    `source: ${frontmatterValue(item.sourceName)}`,
    `url: ${frontmatterValue(item.url)}`,
    `author: ${frontmatterValue(item.author || '')}`,
    `published: ${frontmatterValue(item.publishedAt || '')}`,
    `savedAt: ${frontmatterValue(new Date().toISOString())}`,
    `score: ${Number(item.score) || 0}`,
    `tags:${tags.length ? yamlList(tags) : ' []'}`,
    `summary: ${frontmatterValue(item.summary || '')}`,
    `points:${points.length ? yamlList(points) : ' []'}`,
    `fullText: ${fullText === true}`,
    '---',
    '',
  ].join('\n')
}

function stripLeadingTitle(markdown, title) {
  const lines = String(markdown || '').split('\n')
  let index = 0
  while (index < lines.length && lines[index].trim() === '') index += 1
  const match = (lines[index] || '').replace(/\r$/, '').match(/^#\s+(.+)$/)
  if (!match) return markdown
  const heading = match[1].trim()
  const target = String(title || '').trim()
  if (!target) return markdown
  if (heading === target || heading.includes(target) || target.includes(heading)) {
    lines.splice(index, 1)
    if (lines[index]?.trim() === '') lines.splice(index, 1)
    return lines.join('\n').trim()
  }
  return markdown
}

function bodyFor(item, markdown, fullText) {
  const header = [`# ${item.title}`, '', `> 来源：${item.sourceName} · 发布：${item.publishedAt || '未知'} · 原文：${item.url}`, '']
  const prefix = `${header.join('\n')}\n`
  if (fullText && markdown) return `${prefix}${stripLeadingTitle(markdown, item.title)}\n`
  const fallback = [
    `> 未能抓取到正文，以下为速览摘要。`,
    '',
    item.summary || item.abstract || '（无摘要）',
    '',
    ...(Array.isArray(item.points) ? item.points.map((point) => `- ${point}`) : []),
    '',
    `原文：${item.url}`,
    '',
  ]
  return `${prefix}${fallback.join('\n')}`
}

function arxivIdFromUrl(url) {
  const match = String(url || '').match(/arxiv\.org\/(?:abs|pdf)\/([a-zA-Z0-9.\-/]+?)(?:v\d+)?(?:\.pdf)?$/i)
  return match ? match[1].replace(/\/$/, '') : ''
}

function githubReleaseFromUrl(url) {
  const match = String(url || '').match(/^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/]+)\/releases\/tag\/(.+)$/i)
  return match ? { owner: match[1], repo: match[2], tag: decodeURIComponent(match[3]) } : null
}

async function extractModelscope(item) {
  const id = item.extra?.modelscopeId
  if (!id) return null
  const data = await fetchJson(`https://modelscope.cn/api/v1/articles/${id}`, { timeout: 30000 })
  const article = data?.Data?.Articles?.[0]
  if (!article) return null
  const markdown = String(article.ContentMd || '').trim()
  if (markdown) return { markdown, fullText: true, title: article.Title || item.title }
  const content = String(article.Content || '').trim()
  if (!content) return null
  if (String(article.ContentType || '').toLowerCase() === 'md') {
    return { markdown: content, fullText: true, title: article.Title || item.title }
  }
  return { markdown: htmlToMarkdown(content, `https://modelscope.cn/community/${id}`), fullText: true, title: article.Title || item.title }
}

async function extractGithubRelease(item) {
  const parsed = githubReleaseFromUrl(item.url)
  if (!parsed) return null
  const url = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/releases/tags/${encodeURIComponent(parsed.tag)}`
  const data = await fetchJson(url, { timeout: 30000 })
  const body = String(data?.body || '').trim()
  if (!body) return null
  return { markdown: body, fullText: true, title: data.name || parsed.tag }
}

async function extractArxiv(item) {
  const id = arxivIdFromUrl(item.url)
  if (!id) return null
  const candidates = [`https://arxiv.org/html/${id}`, `https://ar5iv.labs.arxiv.org/html/${id}`]
  for (const url of candidates) {
    try {
      const html = await fetchText(url, { timeout: 35000, maxBytes: 16 * 1024 * 1024 })
      const article = readableArticle(html, url)
      if (!article) continue
      const text = article.text || ''
      const looksLikeAbstractPage = /Submission history|Cite as|arXiv-issued DOI/i.test(text) && !/References/i.test(text)
      if (text.length > 2500 && !looksLikeAbstractPage) {
        return { markdown: htmlToMarkdown(article.html, item.url), fullText: true, title: article.title || item.title }
      }
    } catch {
      // try the next HTML source
    }
  }
  return null
}

async function extractWebPage(item) {
  const html = await fetchText(item.url, { timeout: 35000, maxBytes: 12 * 1024 * 1024 })
  const article = readableArticle(html, item.url)
  if (!article || article.text.length < 300) return null
  return { markdown: htmlToMarkdown(article.html, item.url), fullText: true, title: article.title || item.title }
}

export async function extractItem(item) {
  const attempts = []
  if (item.sourceId === 'src_modelscope' || item.extra?.modelscopeId) attempts.push(() => extractModelscope(item))
  const arxivPaper = item.sourceKind === 'paper' && Boolean(arxivIdFromUrl(item.url))
  if (arxivPaper) attempts.push(() => extractArxiv(item))
  if (githubReleaseFromUrl(item.url)) attempts.push(() => extractGithubRelease(item))
  if (!arxivPaper) attempts.push(() => extractWebPage(item))
  let lastError = null
  for (const attempt of attempts) {
    try {
      const result = await attempt()
      if (result && result.markdown && result.markdown.trim().length > 0) return result
    } catch (cause) {
      lastError = cause
    }
  }
  if (lastError) {
    return { markdown: '', fullText: false, title: item.title, error: String(lastError.message || lastError) }
  }
  if (arxivPaper) {
    return { markdown: '', fullText: false, title: item.title, error: '未找到这篇论文的 HTML 全文（arXiv / ar5iv 均未提供），已保存摘要与原文链接' }
  }
  return { markdown: '', fullText: false, title: item.title }
}

export async function saveMarkdown({ settings, item, filename, dir, force = false }) {
  const targetDir = expandHome(dir || settings.saveDir)
  if (!targetDir) throw new SaveError('BAD_DIR', '保存目录为空')
  if (!isAbsolute(targetDir)) throw new SaveError('BAD_DIR', `保存目录必须是绝对路径：${targetDir}`)
  const resolvedDir = resolve(targetDir)
  await mkdir(resolvedDir, { recursive: true })
  const info = await stat(resolvedDir)
  if (!info.isDirectory()) throw new SaveError('BAD_DIR', `不是目录：${resolvedDir}`)

  const safeName = sanitizeFilename(filename, item.title)
  const target = resolve(resolvedDir, safeName)
  if (target !== join(resolvedDir, safeName) || !target.startsWith(`${resolvedDir}${sep}`)) {
    throw new SaveError('BAD_NAME', '文件名不合法')
  }
  if (!force) {
    const existing = await stat(target).catch(() => undefined)
    if (existing) throw new SaveError('FILE_EXISTS', `文件已存在：${basename(target)}`)
  }

  const extracted = await extractItem(item)
  const fullText = extracted.fullText === true && extracted.markdown.trim().length > 0
  const markdown = `${buildFrontmatter(item, { fullText })}\n${bodyFor(item, extracted.markdown, fullText)}`.replace(/\r\n/g, '\n')
  const temp = `${target}.${randomUUID().slice(0, 8)}.tmp`
  await writeFile(temp, markdown, 'utf8')
  await rename(temp, target)
  return {
    path: target,
    bytes: Buffer.byteLength(markdown, 'utf8'),
    fullText,
    title: item.title,
    warning: extracted.error && !fullText ? extracted.error : undefined,
  }
}
