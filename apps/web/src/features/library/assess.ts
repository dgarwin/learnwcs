// How a drill felt (easy, just right, hard) the last time you did it, and
// filtering and sorting your drills and circuits by that and by when. Pure, so
// it is unit tested without the screens. Circuits have no rating of their own:
// they show under "any", and sort after the drills that have one.
import type { Assessment, AssessmentDoc } from '@8bit/shared'
import type { LibraryEntry } from '../../data/client.ts'
import { titleOf } from './filter.ts'

export const RATINGS: readonly Assessment[] = ['easy', 'right', 'hard']
export const RATING_LABEL: Record<Assessment, string> = { easy: 'Easy', right: 'Just right', hard: 'Hard' }

export const FEELS = ['any', 'easy', 'right', 'hard', 'unrated'] as const
export type FeelFilter = (typeof FEELS)[number]
export const FEEL_LABEL: Record<FeelFilter, string> = { any: 'Any', easy: 'Easy', right: 'Just right', hard: 'Hard', unrated: 'Not rated' }

export const WHENS = ['any', 'week', 'stale'] as const
export type WhenFilter = (typeof WHENS)[number]
export const WHEN_LABEL: Record<WhenFilter, string> = { any: 'Any time', week: 'This week', stale: 'Not this week' }

export const SORTS = ['saved', 'recent', 'oldest', 'hardest', 'easiest', 'name'] as const
export type SortBy = (typeof SORTS)[number]
export const SORT_LABEL: Record<SortBy, string> = {
  saved: 'Newest',
  recent: 'Last done',
  oldest: 'Longest ago',
  hardest: 'Hardest',
  easiest: 'Easiest',
  name: 'A to Z',
}

export type Assessments = Readonly<Record<string, AssessmentDoc>>

const DAY_MS = 86_400_000
const WEEK_MS = 7 * DAY_MS
const HARDNESS: Record<Assessment, number> = { easy: 0, right: 1, hard: 2 }

/** The rating for a library entry: drills only. */
export function assessmentOf(e: LibraryEntry, map: Assessments): AssessmentDoc | undefined {
  return e.item ? map[e.id] : undefined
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
  when: WhenFilter
}

export const ANY: AssessQuery = { feel: 'any', when: 'any' }

/** Entries matching the feel and when filters. Anything but "any" narrows to drills. */
export function filterByAssessment(entries: readonly LibraryEntry[], q: AssessQuery, map: Assessments, now: Date = new Date()): LibraryEntry[] {
  if (q.feel === 'any' && q.when === 'any') return [...entries]
  return entries.filter((e) => {
    if (!e.item) return false
    const a = map[e.id]
    if (q.feel === 'unrated' ? !!a : q.feel !== 'any' && a?.rating !== q.feel) return false
    const recent = !!a && now.getTime() - Date.parse(a.at) < WEEK_MS
    if (q.when === 'week' && !recent) return false
    if (q.when === 'stale' && recent) return false
    return true
  })
}

/** Sorted copy. Ties, and entries with no rating, keep a stable order: newest saved first. */
export function sortEntries(entries: readonly LibraryEntry[], sort: SortBy, map: Assessments): LibraryEntry[] {
  const saved = (a: LibraryEntry, b: LibraryEntry) => b.savedAt.localeCompare(a.savedAt)
  const at = (e: LibraryEntry) => assessmentOf(e, map)?.at
  const hard = (e: LibraryEntry) => {
    const a = assessmentOf(e, map)
    return a ? HARDNESS[a.rating] : null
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
      // Never done (no rating) first among drills: that is what has waited longest. Circuits last.
      return out.sort((a, b) => Number(!a.item) - Number(!b.item) || (at(a) ?? '').localeCompare(at(b) ?? '') || saved(a, b))
    case 'hardest':
      return out.sort((a, b) => rated(hard(a), hard(b)) || (hard(b) ?? 0) - (hard(a) ?? 0) || saved(a, b))
    case 'easiest':
      return out.sort((a, b) => rated(hard(a), hard(b)) || (hard(a) ?? 0) - (hard(b) ?? 0) || saved(a, b))
  }
}
