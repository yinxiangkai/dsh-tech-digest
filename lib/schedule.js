/**
 * Wall-clock scheduling in the user's IANA zone. The plugin does not use the
 * Host Schedule service: a page-only push needs no Session delivery, so a
 * single owned timer (plus a catch-up pass on startup) is the whole mechanism.
 */
import { DateTime, IANAZone } from 'luxon'
import { CADENCES } from './store.js'

const WEEKDAY_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日']

export function validZone(zone) {
  return typeof zone === 'string' && IANAZone.isValidZone(zone)
}

/** The first strictly-future local occurrence of the configured time. */
export function nextRunAt(schedule, from = Date.now()) {
  const zone = validZone(schedule?.timeZone) ? schedule.timeZone : 'Asia/Shanghai'
  const [hour, minute] = String(schedule?.time || '08:30')
    .split(':')
    .map((part) => Number(part) || 0)
  const days =
    schedule?.cadence === 'daily'
      ? [1, 2, 3, 4, 5, 6, 7]
      : schedule?.cadence === 'weekdays'
        ? [1, 2, 3, 4, 5]
        : Array.isArray(schedule?.weekdays) && schedule.weekdays.length > 0
          ? schedule.weekdays
          : [1, 2, 3, 4, 5]
  const base = DateTime.fromMillis(from, { zone })
  if (!base.isValid) return new Date(from + 86400_000).toISOString()
  let cursor = base.startOf('day').set({ hour, minute, second: 0, millisecond: 0 })
  if (!cursor.isValid) cursor = base.startOf('day').plus({ days: 1 })
  for (let index = 0; index < 21; index += 1) {
    if (days.includes(cursor.weekday) && cursor.toMillis() > from) return cursor.toUTC().toISO()
    cursor = cursor.plus({ days: 1 })
    if (!cursor.isValid) break
  }
  return base.plus({ days: 1 }).toISO()
}

export function describeSchedule(schedule) {
  const time = String(schedule?.time || '08:30')
  const zone = schedule?.timeZone || 'Asia/Shanghai'
  if (!CADENCES.includes(schedule?.cadence) || schedule?.cadence === 'daily') return `每天 ${time}（${zone}）`
  if (schedule.cadence === 'weekdays') return `工作日 ${time}（${zone}）`
  const names = (schedule.weekdays || [1]).map((day) => WEEKDAY_NAMES[day] || '').filter(Boolean).join('、')
  return `每${names || '周一'} ${time}（${zone}）`
}
