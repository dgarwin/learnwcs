// Progress is training days and minutes, nothing else. Any practice makes
// the day count ("That counts. Every minute does."), and credit caps at 20
// minutes a day, so a marathon session can't buy a week of days.
import type { BoardRow, DayDoc } from './types.ts'

export const DAY_CAP_SEC = 20 * 60
export const DAY_MIN_SEC = 1
export const WINDOW_DAYS = 28

/** The local calendar day (yyyy-mm-dd) of an instant in a timezone. */
export function localDay(at: Date | string, tz: string): string {
  const d = typeof at === 'string' ? new Date(at) : at
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** Adds a session's seconds to a day, capping the credited part. */
export function creditDay(prev: DayDoc | undefined, addSec: number): DayDoc {
  const raw = (prev?.rawSeconds ?? 0) + Math.max(0, Math.round(addSec))
  return { seconds: Math.min(DAY_CAP_SEC, raw), rawSeconds: raw }
}

export function dayCounts(d: DayDoc | undefined): boolean {
  return !!d && d.seconds >= DAY_MIN_SEC
}

/** Shifts a yyyy-mm-dd key by whole days. */
export function addDays(day: string, n: number): string {
  const t = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) + n * 86_400_000
  return new Date(t).toISOString().slice(0, 10)
}

/** days28 and minutes28 over the 28 days ending on `today` (inclusive). */
export function stats28(days: Record<string, DayDoc>, today: string): { days28: number; minutes28: number } {
  let n = 0
  let sec = 0
  for (let i = 0; i < WINDOW_DAYS; i++) {
    const d = days[addDays(today, -i)]
    if (dayCounts(d)) n++
    sec += d?.seconds ?? 0
  }
  return { days28: n, minutes28: Math.floor(sec / 60) }
}

/** Board order: most days, then most minutes, then name A to Z. */
export function sortBoard<T extends Pick<BoardRow, 'days28' | 'minutes28' | 'displayName'>>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) => b.days28 - a.days28 || b.minutes28 - a.minutes28 || a.displayName.localeCompare(b.displayName, 'en'),
  )
}
