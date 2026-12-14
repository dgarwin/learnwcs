// Time-of-day alignment for reminders, in the person's own timezone. Pure: no
// clock, no I/O. Uses Intl only, so it follows the IANA rules (DST included)
// of whatever Node runs it.
import type { SettingsDoc, Weekday } from '@8bit/shared'

export type ReminderPrefs = Pick<SettingsDoc['reminders'], 'days' | 'time' | 'tz'>

const WEEKDAYS: readonly Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const DAY_MS = 86_400_000

interface LocalParts {
  y: number
  m: number // 1-12
  d: number
  hh: number
  mm: number
  ss: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

/** A known IANA zone, or UTC for anything Intl doesn't recognise. */
export function safeTz(tz: string): string {
  if (formatters.has(tz)) return tz
  try {
    formatter(tz)
    return tz
  } catch {
    return 'UTC'
  }
}

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    })
    formatters.set(tz, f)
  }
  return f
}

/** The wall-clock reading in `tz` at instant `t`. */
export function localParts(t: Date, tz: string): LocalParts {
  const out: Record<string, number> = {}
  for (const p of formatter(safeTz(tz)).formatToParts(t)) if (p.type !== 'literal') out[p.type] = Number(p.value)
  return { y: out.year, m: out.month, d: out.day, hh: out.hour % 24, mm: out.minute, ss: out.second }
}

/** Minutes the zone is ahead of UTC at instant `t`. */
function offsetMin(t: Date, tz: string): number {
  const p = localParts(t, tz)
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm, p.ss)
  return Math.round((asUtc - Math.floor(t.getTime() / 1000) * 1000) / 60_000)
}

/**
 * The instant at which the wall clock in `tz` reads y-m-d hh:mm. In a DST
 * gap (a time that doesn't exist) it lands just after the gap; in an overlap
 * (a time that happens twice) it picks the first.
 */
export function zonedInstant(y: number, m: number, d: number, hh: number, mm: number, tz: string): Date {
  const wall = Date.UTC(y, m - 1, d, hh, mm)
  // Try the offsets in force a day either side; the earliest that reads back right wins.
  const offsets = new Set([offsetMin(new Date(wall - DAY_MS), tz), offsetMin(new Date(wall), tz), offsetMin(new Date(wall + DAY_MS), tz)])
  const fits = [...offsets]
    .map((o) => new Date(wall - o * 60_000))
    .filter((t) => {
      const p = localParts(t, tz)
      return p.y === y && p.m === m && p.d === d && p.hh === hh && p.mm === mm
    })
    .sort((a, b) => a.getTime() - b.getTime())
  if (fits.length) return fits[0]
  // A DST gap: use the offset from before the jump, which reads one hour later.
  return new Date(wall - offsetMin(new Date(wall - DAY_MS), tz) * 60_000)
}

/** The weekday of a calendar date (no timezone involved). */
function weekdayOf(y: number, m: number, d: number): Weekday {
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}

/** Calendar date arithmetic, by whole days. */
function addCalendarDays(y: number, m: number, d: number, n: number): [number, number, number] {
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]
}

/**
 * The first moment at or after `date` that falls on one of the chosen days at
 * the chosen local time, in the chosen timezone. Null when no day is chosen.
 */
export function alignToPreference(date: Date, prefs: ReminderPrefs): Date | null {
  if (prefs.days.length === 0) return null
  const tz = safeTz(prefs.tz)
  const [hh, mm] = prefs.time.split(':').map(Number)
  const start = localParts(date, tz)
  // Eight days covers "later today" through "same weekday next week".
  for (let i = 0; i <= 8; i++) {
    const [y, m, d] = addCalendarDays(start.y, start.m, start.d, i)
    if (!prefs.days.includes(weekdayOf(y, m, d))) continue
    const t = zonedInstant(y, m, d, hh, mm, tz)
    if (t.getTime() >= date.getTime()) return t
  }
  return null
}

/** Local midnight of the calendar day `days` after the local day of `t`. */
export function startOfLocalDay(t: Date, tz: string, days = 0): Date {
  const p = localParts(t, safeTz(tz))
  const [y, m, d] = addCalendarDays(p.y, p.m, p.d, days)
  return zonedInstant(y, m, d, 0, 0, safeTz(tz))
}

/**
 * When the reminder `gapDays` after `from` is due: the chosen time on the
 * local day `gapDays` later, or the next chosen day after that. Counting in
 * local days keeps the schedule on 1, 3, 7, 15 and 31 days after an app open
 * whatever time of day the open or the send happened, and across DST.
 */
export function scheduleAfter(from: Date, gapDays: number, prefs: ReminderPrefs | null): Date | null {
  if (!prefs) return new Date(from.getTime() + gapDays * DAY_MS)
  return alignToPreference(startOfLocalDay(from, prefs.tz, gapDays), prefs)
}

/** yyyy-mm-dd and HH:mm on the local clock. */
export function localDayKey(t: Date, tz: string): string {
  const p = localParts(t, tz)
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
}
export function localHhmm(t: Date, tz: string): string {
  const p = localParts(t, tz)
  return `${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}`
}
export function localWeekday(t: Date, tz: string): Weekday {
  const p = localParts(t, tz)
  return weekdayOf(p.y, p.m, p.d)
}
