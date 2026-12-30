// How hard a drill felt (easy, just right, hard) the last time you rated it,
// and when you last did it (from your sessions and ratings): the line on each
// row, filtering by difficulty, and sorting by it or by when you last did it.
// A circuit has no rating of its own: it takes its drills' latest rating and
// the last time you did any of them. Pure, so it is unit tested without the
// screens.
import { srs, type Assessment, type AssessmentDoc, type SessionDoc } from '@8bit/shared'
import type { LibraryEntry } from '../../data/client.ts'
import { titleOf } from './filter.ts'

export const RATINGS: readonly Assessment[] = ['easy', 'right', 'hard']
export const RATING_LABEL: Record<Assessment, string> = { easy: 'Easy', right: 'Just right', hard: 'Hard' }

export const FEELS = ['any', 'easy', 'right', 'hard', 'unrated'] as const
export type FeelFilter = (typeof FEELS)[number]
export const FEEL_LABEL: Record<FeelFilter, string> = { any: 'Any', easy: 'Easy', right: 'Just right', hard: 'Hard', unrated: 'Not rated' }

export const SORTS = ['suggested', 'saved', 'recent', 'oldest', 'hardest', 'easiest', 'name'] as const
export type SortBy = (typeof SORTS)[number]
export const SORT_LABEL: Record<SortBy, string> = {
  suggested: 'Suggested',
  saved: 'Newest added',
  recent: 'Done recently',
  oldest: 'Done longest ago',
  hardest: 'Hardest',
  easiest: 'Easiest',
  name: 'A to Z',
}

export type Assessments = Readonly<Record<string, AssessmentDoc>>

const HARDNESS: Record<Assessment, number> = { easy: 0, right: 1, hard: 2 }

/** What you know about a drill: its latest rating (and when), and when you last did it. */
export interface Recent {
  rating?: Assessment
  ratedAt?: string
  /** When you last finished it. */
  at: string
  /** Spaced practice (srs.ts): when it's next worth doing, and the gap in days that got it there. */
  due?: string
  interval?: number
}
export type Recents = Readonly<Record<string, Recent>>

const later = (a: string | undefined, b: string) => (a && a > b ? a : b)

/** Per drill id: the latest rating, and the last time it was done (a session that had it, or a rating). */
export function recentsOf(ratings: Assessments, sessions: readonly Pick<SessionDoc, 'startedAt' | 'seconds' | 'items'>[]): Record<string, Recent> {
  const out: Record<string, Recent> = {}
  for (const s of sessions) {
    const end = new Date(new Date(s.startedAt).getTime() + s.seconds * 1000).toISOString()
    for (const id of s.items) out[id] = { ...out[id], at: later(out[id]?.at, end) }
  }
  for (const [id, a] of Object.entries(ratings)) {
    // Ratings saved before the schedule existed: schedule them from that one rating.
    const s = a.due && a.interval !== undefined ? { due: a.due, interval: a.interval } : srs.replay(a.history ?? [{ rating: a.rating, at: a.at }])
    out[id] = { ...out[id], rating: a.rating, ratedAt: a.at, at: later(out[id]?.at, a.at), ...(s ? { due: s.due, interval: s.interval } : {}) }
  }
  return out
}

/**
 * How a session felt: the ratings given to its drills at that session (each
 * rating carries the session's startedAt), counted, easiest first. Empty when
 * nothing was rated then.
 */
/** How a drill felt in the session that started at `at`, if you said. */
export function feelAt(a: AssessmentDoc | undefined, at: string): Assessment | undefined {
  return a?.history?.find((h) => h.at === at)?.rating ?? (a?.at === at ? a.rating : undefined)
}

export function sessionFeel(s: Pick<SessionDoc, 'startedAt' | 'items'>, ratings: Assessments): { rating: Assessment; n: number }[] {
  const count: Partial<Record<Assessment, number>> = {}
  for (const id of new Set(s.items)) {
    const r = feelAt(ratings[id], s.startedAt)
    if (r) count[r] = (count[r] ?? 0) + 1
  }
  return RATINGS.flatMap((rating) => (count[rating] ? [{ rating, n: count[rating]! }] : []))
}

/** A drill's own; a circuit's from its drills: the latest rating (the harder on a tie) and the last time any was done. */
export function recentOf(e: LibraryEntry, map: Recents): Recent | undefined {
  if (e.item) return map[e.id]
  if (!e.circuit) return undefined
  let out: Recent | undefined
  for (const { itemId } of e.circuit.steps) {
    const r = map[itemId]
    if (!r) continue
    out = { ...out, at: later(out?.at, r.at) }
    if (r.rating && r.ratedAt) {
      const newer = !out.ratedAt || r.ratedAt > out.ratedAt
      const tieHarder = r.ratedAt === out.ratedAt && out.rating && HARDNESS[r.rating] > HARDNESS[out.rating]
      if (newer || tieHarder) Object.assign(out, { rating: r.rating, ratedAt: r.ratedAt })
    }
  }
  return out
}

/** "today", "yesterday", "3 days ago": calendar days on this device. */
export function daysAgo(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  const day = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())
  const n = Math.max(0, Math.round((day(now) - day(d)) / 86_400_000))
  return n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`
}

/** "Hard · 3 days ago", "Done yesterday" (never rated), or null if never done. */
export function recentLine(r: Recent | undefined, now: Date = new Date()): string | null {
  if (!r) return null
  return r.rating ? `${RATING_LABEL[r.rating]} · ${daysAgo(r.at, now)}` : `Done ${daysAgo(r.at, now)}`
}

/** "Dec 13" this year, "Dec 13, 2025" before, in the device's own calendar. */
export function shortDate(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  const sameYear = d.getFullYear() === now.getFullYear()
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
}

/** "Hard · Dec 13", or null with no rating yet. */
export function assessLine(a: AssessmentDoc | undefined, now: Date = new Date()): string | null {
  return a ? `${RATING_LABEL[a.rating]} · ${shortDate(a.at, now)}` : null
}

export interface AssessQuery {
  feel: FeelFilter
}

export const ANY: AssessQuery = { feel: 'any' }

/** Entries of that difficulty (or not rated yet); a circuit by its drills' latest rating. */
export function filterByAssessment(entries: readonly LibraryEntry[], q: AssessQuery, map: Recents): LibraryEntry[] {
  if (q.feel === 'any') return [...entries]
  return entries.filter((e) => {
    const r = recentOf(e, map)?.rating
    return q.feel === 'unrated' ? !r : r === q.feel
  })
}

const DAY_MS = 86_400_000

/**
 * How much a drill wants doing now (srs.urgency): overdue by how many of its
 * own intervals. Done but never rated: due a day after. Never done: due now
 * (0), so overdue drills come first and new ones fill in.
 */
export function drillUrgency(r: Recent | undefined, now: Date): number {
  if (!r) return 0
  if (r.due && r.interval !== undefined) return srs.urgency({ due: r.due, interval: r.interval }, now)
  return srs.urgency({ due: new Date(Date.parse(r.at) + DAY_MS).toISOString(), interval: 1 }, now)
}

/** A drill's urgency, or a circuit's: the average of its drills', so a circuit comes up when most of it is due. */
export function urgencyOf(e: LibraryEntry, map: Recents, now: Date): number {
  if (e.item) return drillUrgency(map[e.id], now)
  const ids = [...new Set(e.circuit?.steps.map((s) => s.itemId) ?? [])]
  if (ids.length === 0) return -Infinity
  return ids.reduce((n, id) => n + drillUrgency(map[id], now), 0) / ids.length
}

export const SUGGEST_COUNT = 3

/**
 * The three to do now: the most urgent drills and circuits, with no overlap
 * (a drill isn't suggested next to a circuit that has it, nor a circuit next
 * to one of its drills). Ties: newest saved first.
 */
export function suggestions(entries: readonly LibraryEntry[], map: Recents, now: Date = new Date(), n = SUGGEST_COUNT): string[] {
  const ranked = [...entries]
    .map((e) => ({ e, u: urgencyOf(e, map, now) }))
    .filter((x) => x.u > -Infinity)
    .sort((a, b) => b.u - a.u || b.e.savedAt.localeCompare(a.e.savedAt))
  const picked: LibraryEntry[] = []
  const covered = new Set<string>()
  for (const { e } of ranked) {
    if (picked.length >= n) break
    const drills = e.item ? [e.id] : [...new Set(e.circuit!.steps.map((s) => s.itemId))]
    if (e.item ? covered.has(e.id) : drills.some((d) => covered.has(d))) continue
    picked.push(e)
    for (const d of drills) covered.add(d)
  }
  return picked.map((e) => e.id)
}

/** Sorted copy, starred first (each part in the chosen order). Ties, and entries with no rating, keep a stable order: newest saved first. */
export function sortEntries(entries: readonly LibraryEntry[], sort: SortBy, map: Recents, now: Date = new Date()): LibraryEntry[] {
  const out = sortedBy(entries, sort, map, now)
  return [...out.filter((e) => e.starred), ...out.filter((e) => !e.starred)]
}

function sortedBy(entries: readonly LibraryEntry[], sort: SortBy, map: Recents, now: Date): LibraryEntry[] {
  const saved = (a: LibraryEntry, b: LibraryEntry) => b.savedAt.localeCompare(a.savedAt)
  const at = (e: LibraryEntry) => recentOf(e, map)?.at
  const hard = (e: LibraryEntry) => {
    const r = recentOf(e, map)?.rating
    return r ? HARDNESS[r] : null
  }
  const rated = (x: unknown, y: unknown) => (x === undefined || x === null ? 1 : 0) - (y === undefined || y === null ? 1 : 0)
  const out = [...entries]
  switch (sort) {
    case 'suggested': {
      // The three suggestions first, in order, then everything else by how much it wants doing.
      const top = suggestions(entries, map, now)
      const place = (e: LibraryEntry) => { const i = top.indexOf(e.id); return i < 0 ? top.length : i }
      return out.sort((a, b) => place(a) - place(b) || urgencyOf(b, map, now) - urgencyOf(a, map, now) || saved(a, b))
    }
    case 'saved':
      return out.sort(saved)
    case 'name':
      return out.sort((a, b) => titleOf(a).localeCompare(titleOf(b)) || saved(a, b))
    case 'recent':
      return out.sort((a, b) => rated(at(a), at(b)) || (at(b) ?? '').localeCompare(at(a) ?? '') || saved(a, b))
    case 'oldest':
      // Never done first: that is what has waited longest.
      return out.sort((a, b) => (at(a) ?? '').localeCompare(at(b) ?? '') || saved(a, b))
    case 'hardest':
      return out.sort((a, b) => rated(hard(a), hard(b)) || (hard(b) ?? 0) - (hard(a) ?? 0) || saved(a, b))
    case 'easiest':
      return out.sort((a, b) => rated(hard(a), hard(b)) || (hard(a) ?? 0) - (hard(b) ?? 0) || saved(a, b))
  }
}

/** "Due now", "Due tomorrow", "Due in 5 days". */
export function dueLine(due: string, now: Date = new Date()): string {
  const days = Math.ceil((Date.parse(due) - now.getTime()) / DAY_MS)
  if (days <= 0) return 'Due now'
  if (days === 1) return 'Due tomorrow'
  return `Due in ${days} days`
}

/** Smart collection: lean toward drills you did lately, or ones you haven't done in a while. */
export type SmartPrefer = 'recent' | 'stale'
export const SMART_PREFER_KEY = '8bit.smartPrefer'

/** Harder drills count for more either way. Never rated: in between. */
const WEIGHT: Record<Assessment, number> = { easy: 0.6, right: 1, hard: 1.6 }

/**
 * Smart collection: three drills, by difficulty and recency.
 *  - recent: drills you did lately, the harder ones first, to build on them.
 *    Never-done drills fill in after.
 *  - stale: the ones longest since you did them (never done counts as
 *    longest), the harder ones sooner.
 * Ties: newest saved first.
 */
export function smartDrills(entries: readonly LibraryEntry[], map: Recents, prefer: SmartPrefer, now: Date = new Date(), n = SUGGEST_COUNT): string[] {
  const score = (e: LibraryEntry): number => {
    const r = map[e.id]
    const w = r?.rating ? WEIGHT[r.rating] : 1
    if (!r) return prefer === 'stale' ? Number.MAX_SAFE_INTEGER : -Number.MAX_SAFE_INTEGER
    const days = Math.max(0, (now.getTime() - Date.parse(r.at)) / DAY_MS)
    return prefer === 'recent' ? w * 10 - days : (days + 1) * w
  }
  return entries
    .filter((e) => e.item)
    .map((e) => ({ e, s: score(e) }))
    .sort((a, b) => b.s - a.s || b.e.savedAt.localeCompare(a.e.savedAt))
    .slice(0, n)
    .map((x) => x.e.id)
}

/** The library's sorts, each either way round (LibraryControls). */
export const LIB_SORTS = ['created', 'done', 'suggested', 'difficulty', 'name', 'type'] as const
export type LibSort = (typeof LIB_SORTS)[number]
export type SortDir = 'asc' | 'desc'
export const LIB_SORT_LABEL: Record<LibSort, string> = {
  created: 'Created',
  done: 'Last done',
  suggested: 'Suggested',
  difficulty: 'Difficulty',
  name: 'A to Z',
  type: 'Type',
}
/** Which way each starts: A to Z from A; the rest newest, most due, hardest or collections first. */
export const LIB_SORT_DIR: Record<LibSort, SortDir> = { created: 'desc', done: 'desc', suggested: 'desc', difficulty: 'desc', name: 'asc', type: 'asc' }

/**
 * Sorted copy, starred first (each part in the chosen order). Descending is
 * newest added, done most recently, most due, hardest; ascending the other
 * way (never done first, easiest first). Not rated stays last either way.
 * Type ascending is collections, then drills. Ties: newest added first.
 */
export function sortLibrary(entries: readonly LibraryEntry[], sort: LibSort, dir: SortDir, map: Recents, now: Date = new Date()): LibraryEntry[] {
  const desc = dir === 'desc'
  const saved = (a: LibraryEntry, b: LibraryEntry) => b.savedAt.localeCompare(a.savedAt)
  let out: LibraryEntry[]
  switch (sort) {
    case 'created': out = sortedBy(entries, 'saved', map, now); if (!desc) out.reverse(); break
    case 'done': out = sortedBy(entries, desc ? 'recent' : 'oldest', map, now); break
    case 'suggested': out = sortedBy(entries, 'suggested', map, now); if (!desc) out.reverse(); break
    case 'difficulty': out = sortedBy(entries, desc ? 'hardest' : 'easiest', map, now); break
    case 'name': out = sortedBy(entries, 'name', map, now); if (desc) out.reverse(); break
    case 'type': {
      const k = (e: LibraryEntry) => (e.circuit ? 0 : 1)
      out = [...entries].sort((a, b) => (desc ? k(b) - k(a) : k(a) - k(b)) || saved(a, b))
      break
    }
  }
  return [...out.filter((e) => e.starred), ...out.filter((e) => !e.starred)]
}
