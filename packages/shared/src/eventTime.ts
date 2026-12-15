// When is an event on? A small reader for the events' `schedule` RRULE
// (FREQ=WEEKLY with BYDAY, or FREQ=DAILY), plus `startTime`/`endTime` read as
// wall-clock times in the event's `tz`. The api (check-ins, nearby), the fake
// client and the web app's Tonight tab and map all use this one copy, so they
// agree on what "tonight" is. Exported as the `eventTime` namespace.
import * as scoring from './scoring.ts'
import type { EventDoc } from './types.ts'

/** "Here" check-ins are accepted from an hour before the start to an hour after the end. */
export const GRACE_MS = 3600_000
/** A check-in lasts until two hours after the event ends. */
export const CHECKIN_AFTER_END_MS = 2 * 3600_000

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const
type DayCode = (typeof DAYS)[number]

export interface Rule {
  freq: 'DAILY' | 'WEEKLY' | 'OTHER'
  /** The weekdays it runs on, 0 = Sunday. Empty: never (an unsupported rule). */
  days: Set<number>
}

/** Reads "FREQ=WEEKLY;BYDAY=TH,SA" (an optional "RRULE:" prefix is fine). */
export function parseRule(schedule: string): Rule {
  const parts = new Map<string, string>()
  for (const kv of schedule.replace(/^RRULE:/i, '').split(';')) {
    const [k, v] = kv.split('=')
    if (k && v !== undefined) parts.set(k.trim().toUpperCase(), v.trim().toUpperCase())
  }
  const freq = parts.get('FREQ')
  if (freq === 'DAILY') return { freq: 'DAILY', days: new Set([0, 1, 2, 3, 4, 5, 6]) }
  if (freq === 'WEEKLY') {
    const days = new Set<number>()
    for (const d of (parts.get('BYDAY') ?? '').split(',')) {
      // A weekly rule has no ordinals ("1TH" is monthly), but tolerate a sign or number before the day.
      const i = DAYS.indexOf(d.replace(/^[+-]?\d*/, '') as DayCode)
      if (i >= 0) days.add(i)
    }
    return { freq: 'WEEKLY', days }
  }
  return { freq: 'OTHER', days: new Set() }
}

/** Milliseconds the zone is ahead of UTC at that instant. */
function offsetMs(at: number, tz: string): number {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  })
  const p: Record<string, number> = {}
  for (const x of f.formatToParts(new Date(at))) if (x.type !== 'literal') p[x.type] = Number(x.value)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(at / 1000) * 1000
}

/** The instant a wall-clock time happens on a local day in a zone ("2026-12-17", "20:00", "America/New_York"). */
export function zonedTime(day: string, hhmm: string, tz: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  const [hh, mm] = hhmm.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, hh, mm)
  const first = guess - offsetMs(guess, tz)
  const second = guess - offsetMs(first, tz)
  return new Date(second)
}

/** 0 = Sunday, for a yyyy-mm-dd day. */
export function weekday(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export type EventTimes = Pick<EventDoc, 'schedule' | 'startTime' | 'endTime' | 'tz'>

export interface Occurrence {
  /** The local day it starts on: the check-in document's day. */
  day: string
  start: Date
  end: Date
}

/** The event as it would run on that local day (whether or not the schedule says it does). */
export function occurrenceOn(e: EventTimes, day: string): Occurrence {
  const start = zonedTime(day, e.startTime, e.tz)
  // An end at or before the start means it runs past midnight.
  const endDay = e.endTime <= e.startTime ? scoring.addDays(day, 1) : day
  return { day, start, end: zonedTime(endDay, e.endTime, e.tz) }
}

export function runsOn(e: EventTimes, day: string): boolean {
  return parseRule(e.schedule).days.has(weekday(day))
}

/** The occurrence going on now, counting the grace hour on each side, or null. */
export function currentOccurrence(e: EventTimes, now: Date): Occurrence | null {
  const today = scoring.localDay(now, e.tz)
  const t = now.getTime()
  for (const day of [today, scoring.addDays(today, -1)]) {
    if (!runsOn(e, day)) continue
    const o = occurrenceOn(e, day)
    if (o.start.getTime() - GRACE_MS <= t && t <= o.end.getTime() + GRACE_MS) return o
  }
  return null
}

/** Tonight's occurrence: the one on now, else today's if it has not finished. */
export function tonight(e: EventTimes, now: Date): Occurrence | null {
  const on = currentOccurrence(e, now)
  if (on) return on
  const today = scoring.localDay(now, e.tz)
  if (!runsOn(e, today)) return null
  const o = occurrenceOn(e, today)
  return o.end.getTime() + GRACE_MS >= now.getTime() ? o : null
}

/**
 * Which day a check-in made now belongs to, and when it expires: tonight's
 * occurrence if there is one, else today (a "dancing from home" on an off night).
 */
export function checkinSlot(e: EventTimes, now: Date): { day: string; expiresAt: Date } {
  const o = tonight(e, now)
  if (o) return { day: o.day, expiresAt: new Date(o.end.getTime() + CHECKIN_AFTER_END_MS) }
  const today = scoring.localDay(now, e.tz)
  const nominal = occurrenceOn(e, today).end.getTime() + CHECKIN_AFTER_END_MS
  return { day: today, expiresAt: new Date(Math.max(nominal, now.getTime() + CHECKIN_AFTER_END_MS)) }
}

const LABEL_DAYS: Record<string, string> = { MO: 'Mondays', TU: 'Tuesdays', WE: 'Wednesdays', TH: 'Thursdays', FR: 'Fridays', SA: 'Saturdays', SU: 'Sundays' }

function clock12(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h >= 12 ? 'pm' : 'am'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`
}

/** "Thursdays · 8 pm–11:30 pm": the short line the map's cards and search use. */
export function label(e: Pick<EventDoc, 'schedule' | 'startTime' | 'endTime'>): string {
  const by = /BYDAY=([A-Z,]+)/.exec(e.schedule)?.[1]
  const days = by ? by.split(',').map((d) => LABEL_DAYS[d] ?? d).join(', ') : /FREQ=DAILY/.test(e.schedule) ? 'Every day' : ''
  const time = `${clock12(e.startTime)}–${clock12(e.endTime)}`
  return days ? `${days} · ${time}` : time
}
