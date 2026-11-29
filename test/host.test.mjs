import assert from 'node:assert/strict'
import test from 'node:test'
import { extractJson } from '../lib/llm.js'
import { cleanSettings, cleanSources, defaultSettings } from '../lib/store.js'
import { dedupeItems, heuristicScore } from '../lib/sources.js'
import { nextRunAt, describeSchedule } from '../lib/schedule.js'
import { sanitizeFilename } from '../lib/markdown.js'

test('nextRunAt advances to the next local occurrence', () => {
  const schedule = { cadence: 'daily', time: '08:30', timeZone: 'Asia/Shanghai', weekdays: [1, 2, 3, 4, 5] }
  const from = Date.parse('2026-11-29T02:00:00+08:00')
  assert.equal(nextRunAt(schedule, from), '2026-11-29T00:30:00.000Z')
})

test('nextRunAt skips the weekend for weekdays', () => {
  const schedule = { cadence: 'weekdays', time: '08:30', timeZone: 'Asia/Shanghai', weekdays: [1, 2, 3, 4, 5] }
  const fridayNight = Date.parse('2026-11-27T20:00:00+08:00')
  assert.equal(nextRunAt(schedule, fridayNight), '2026-11-30T00:30:00.000Z')
})

test('nextRunAt honours weekly weekdays', () => {
  const schedule = { cadence: 'weekly', time: '09:00', timeZone: 'Asia/Shanghai', weekdays: [1, 3] }
  const mondayMorning = Date.parse('2026-11-30T10:00:00+08:00')
  assert.equal(nextRunAt(schedule, mondayMorning), '2026-12-02T01:00:00.000Z')
})

test('describeSchedule names the cadence', () => {
  assert.match(describeSchedule({ cadence: 'weekly', time: '09:00', timeZone: 'Asia/Shanghai', weekdays: [1, 3] }), /每周一、周三 09:00/)
})

test('extractJson accepts fenced arrays and wrapped objects', () => {
  assert.deepEqual(extractJson('```json\n[{"a":1}]\n```'), [{ a: 1 }])
  assert.deepEqual(extractJson('结果如下：{"results":[{"b":2}]}'), [{ b: 2 }])
  assert.throws(() => extractJson('no json here'))
})

test('cleanSettings clamps numbers and rejects bad zones', () => {
  const settings = cleanSettings({
    ...defaultSettings(),
    maxItems: 999,
    freshnessDays: -1,
    schedule: { ...defaultSettings().schedule, timeZone: 'Mars/Olympus', time: '99:99' },
  })
  assert.equal(settings.maxItems, 20)
  assert.equal(settings.freshnessDays, 1)
  assert.equal(settings.schedule.timeZone, 'Asia/Shanghai')
  assert.equal(settings.schedule.time, '08:30')
})

test('cleanSources drops invalid rows and normalises weights', () => {
  const value = cleanSources({
    sources: [
      { id: 'src_ok', name: 'OK', type: 'feed', url: 'https://example.com/feed', weight: 99 },
      { id: 'src_bad', name: 'Bad', type: 'nope', url: 'https://example.com' },
      { id: 'src_ftp', name: 'FTP', type: 'feed', url: 'ftp://example.com' },
    ],
  })
  assert.equal(value.sources.length, 1)
  assert.equal(value.sources[0].weight, 5)
})

test('dedupeItems prefers the richer duplicate', () => {
  const short = {
    id: 'a',
    title: 'Hello World',
    url: 'https://example.com/post',
    abstract: 'short',
    sourceKind: 'community',
  }
  const rich = {
    id: 'b',
    title: 'Hello World!',
    url: 'https://example.com/post?utm_source=x',
    abstract: 'a much longer abstract',
    sourceKind: 'blog',
  }
  const result = dedupeItems([short, rich])
  assert.equal(result.length, 1)
  assert.equal(result[0].id, 'b')
})

test('heuristicScore rewards matching directions', () => {
  const topics = [{ name: '推理引擎', weight: 3, keywords: ['vllm', 'sglang'] }]
  const matching = { title: 'vLLM 0.34', abstract: 'serving improvements', publishedAt: new Date().toISOString(), metrics: {} }
  const other = { title: 'Cooking with cats', abstract: 'nothing relevant', publishedAt: new Date().toISOString(), metrics: {} }
  assert.ok(heuristicScore(matching, topics) > heuristicScore(other, topics))
})

test('sanitizeFilename strips separators and appends .md', () => {
  assert.equal(sanitizeFilename('2026-11-29/a:b*c'), '2026-11-29-a-b-c.md')
  assert.equal(sanitizeFilename(''), 'digest-' + new Date().toISOString().slice(0, 10) + '.md')
})
