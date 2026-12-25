// How hard a drill felt (easy, just right, hard) the last time you rated it,
// and when you last did it (from your sessions and ratings): the line on each
// row, filtering by difficulty, and sorting by it or by when you last did it.
// A circuit has no rating of its own: it takes its drills' latest rating and
// the last time you did any of them. Pure, so it is unit tested without the
// screens.
import type { Assessment, AssessmentDoc, SessionDoc } from '@8bit/shared'
import type { LibraryEntry } from '../../data/client.ts'
import { titleOf } from './filter.ts'

export const RATINGS: readonly Assessment[] = ['easy', 'right', 'hard']
export const RATING_LABEL: Record<Assessment, string> = { easy: 'Easy', right: 'Just right', hard: 'Hard' }

export const FEELS = ['any', 'easy', 'right', 'hard', 'unrated'] as const
export type FeelFilter = (typeof FEELS)[number]
export const FEEL_LABEL: Record<FeelFilter, string> = { any: 'Any', easy: 'Easy', right: 'Just right', hard: 'Hard', unrated: 'Not rated' }

export const SORTS = ['saved', 'recent', 'oldest', 'hardest', 'easiest', 'name'] as const
export type SortBy = (typeof SORTS)[number]
export const SORT_LABEL: Record<SortBy, string> = {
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
  for (const [id, a] of Object.entries(ratings)) out[id] = { ...out[id], rating: a.rating, ratedAt: a.at, at: later(out[id]?.at, a.at) }
  return out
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

/** Sorted copy. Ties, and entries with no rating, keep a stable order: newest saved first. */
export function sortEntries(entries: readonly LibraryEntry[], sort: SortBy, map: Recents): LibraryEntry[] {
  const saved = (a: LibraryEntry, b: LibraryEntry) => b.savedAt.localeCompare(a.savedAt)
  const at = (e: LibraryEntry) => recentOf(e, map)?.at
  const hard = (e: LibraryEntry) => {
    const r = recentOf(e, map)?.rating
    return r ? HARDNESS[r] : null
  }
  const rated = (x: unknown, y: unknown) => (x === undefined || x === null ? 1 : 0) - (y === undefined || y === null ? 1 : 0)
  const out = [...entries]
  switch (sort) {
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
