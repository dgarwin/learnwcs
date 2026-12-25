// WS-RANKS, the pure part: which local day a session lands on, a day's credit
// from its sessions, the 28-day window and the boards. The Firestore job
// (job.ts) only reads and writes around these.
//
// Everything is recomputed from the source documents, never added to a
// running total, so a retried trigger, an edited session or a deleted one
// all end in the same day document.
import { BoardRow, geo, scoring } from '@8bit/shared'
import type { DayDoc, LeaderboardDoc, SessionDoc, StatsDoc, UserDoc } from '@8bit/shared'

/** Boards keep the top 100 (LeaderboardDoc.rows.max). */
export const BOARD_SIZE = 100

/** The zone furthest ahead (UTC+14): no local day anywhere is later than its day. */
const AHEAD_TZ = 'Etc/GMT-14'

const tzOk = new Map<string, boolean>()
/** True for an IANA zone this runtime knows. */
export function validTz(tz: string | null | undefined): tz is string {
  if (!tz) return false
  let ok = tzOk.get(tz)
  if (ok === undefined) {
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: tz })
      ok = true
    } catch {
      ok = false
    }
    tzOk.set(tz, ok)
  }
  return ok
}

/** The first valid zone of the list, else UTC. */
export const pickTz = (...zones: (string | null | undefined)[]): string => zones.find(validTz) ?? 'UTC'

/** The local day a session counts on: its start, in its own zone (else the fallback, else UTC). */
export function sessionDay(s: Pick<SessionDoc, 'startedAt' | 'tz'>, fallbackTz?: string | null): string {
  return scoring.localDay(s.startedAt, pickTz(s.tz, fallbackTz))
}

/**
 * The startedAt range that holds every session of a local day, as strings for
 * a Firestore range query. startedAt may carry any UTC offset, and its date
 * prefix is at most 2 days from the local day in any zone, so [day-3, day+3)
 * is wide enough; the exact day is checked with sessionDay afterwards.
 */
export function startedAtRange(day: string): [string, string] {
  return [scoring.addDays(day, -3), scoring.addDays(day, 3)]
}

/** A day's document from all its sessions; null when nothing was practised that day. */
export function dayFromSessions(sessions: Pick<SessionDoc, 'seconds'>[]): DayDoc | null {
  const raw = sessions.reduce((n, s) => n + Math.max(0, Math.round(s.seconds)), 0)
  return raw > 0 ? scoring.creditDay(undefined, raw) : null
}

/**
 * The last day of the 28-day window: today in the person's zone, or a later
 * day they already trained on (their zone may be ahead of the one we know).
 */
export function windowEnd(now: Date, tz: string, dayKeys: Iterable<string>): string {
  let end = scoring.localDay(now, pickTz(tz))
  const latest = scoring.localDay(now, AHEAD_TZ)
  for (const k of dayKeys) if (k > end && k <= latest) end = k
  return end
}

/** days28 and minutes28 at `now` from a person's day documents. */
export function statsFrom(days: Record<string, DayDoc>, now: Date, tz: string): StatsDoc {
  const s = scoring.stats28(days, windowEnd(now, tz, Object.keys(days)))
  return { ...s, updatedAt: now.toISOString() }
}

/** The day keys a stats recompute needs: the window plus slack for zones. */
export function windowKeys(now: Date): [string, string] {
  const latest = scoring.localDay(now, AHEAD_TZ)
  return [scoring.addDays(latest, -(scoring.WINDOW_DAYS + 1)), latest]
}

export interface BoardPerson {
  uid: string
  user: Pick<UserDoc, 'handle' | 'displayName' | 'sprite' | 'homeScene' | 'move'>
  stats: Pick<StatsDoc, 'days28' | 'minutes28'>
}

/** Someone shows on a board once they trained in the window. Nobody sits at the bottom with zero. */
export const onBoard = (s: Pick<StatsDoc, 'days28' | 'minutes28'>) => s.days28 > 0 || s.minutes28 > 0

/**
 * The global board and one board per home scene: days practiced, then
 * name A to Z (scoring.sortBoard), top 100 each.
 */
export function buildBoards(people: BoardPerson[], now: Date, cells: ReadonlyMap<string, string> = new Map()): LeaderboardDoc[] {
  const updatedAt = now.toISOString()
  const scenes = new Map<string, BoardRow[]>()
  const all: BoardRow[] = []
  for (const p of people) {
    if (!onBoard(p.stats)) continue
    const parsed = BoardRow.safeParse({
      uid: p.uid, handle: p.user.handle, displayName: p.user.displayName, sprite: p.user.sprite,
      ...(p.user.move ? { move: p.user.move } : {}),
      days28: p.stats.days28, minutes28: p.stats.minutes28,
    })
    if (!parsed.success) continue
    all.push(parsed.data)
    const scene = p.user.homeScene
    if (!scenes.has(scene)) scenes.set(scene, [])
    scenes.get(scene)!.push(parsed.data)
  }
  const board = (scope: string, rows: BoardRow[]): LeaderboardDoc =>
    ({ scope, rows: scoring.sortBoard(rows).slice(0, BOARD_SIZE), updatedAt })
  // Everyone who set a location gets their Local board (the people within 100 miles), even when it's empty.
  const local = [...geo.localBoards(cells, all, scoring.sortBoard, BOARD_SIZE)]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([uid, rows]) => board(`local-${uid}`, rows))
  return [board('global', all), ...[...scenes].sort(([a], [b]) => a.localeCompare(b)).map(([s, rows]) => board(`scene:${s}`, rows)), ...local]
}
