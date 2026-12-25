// The practice log's grouping: sessions by the local day they counted toward.
import { scoring, type SessionDoc, type WithId } from '@8bit/shared'

/** yyyy-mm, moved by `by` months. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export interface LogDay {
  day: string
  minutes: number
  seconds: number
  drills: number
  rows: { id: string; title: string; minutes: number; drills: number }[]
}

/** Sessions of one month, by the local day each counted toward, newest first. Minutes round up, as everywhere. */
export function logDays(sessions: WithId<SessionDoc>[], month: string, titleOf: (s: SessionDoc) => string): LogDay[] {
  const byDay = new Map<string, LogDay>()
  for (const s of sessions) {
    const day = scoring.localDay(s.startedAt, s.tz)
    if (!day.startsWith(month)) continue
    const d = byDay.get(day) ?? { day, minutes: 0, seconds: 0, drills: 0, rows: [] }
    const drills = new Set(s.items).size
    d.seconds += s.seconds
    d.drills += drills
    d.rows.push({ id: s.id, title: titleOf(s), minutes: Math.ceil(s.seconds / 60), drills })
    byDay.set(day, d)
  }
  for (const d of byDay.values()) d.minutes = Math.ceil(d.seconds / 60)
  return [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day))
}
