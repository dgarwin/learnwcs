// Spaced practice, the Anki way (its take on SuperMemo-2), for drills: each
// rating schedules the next time a drill is worth doing. Easy pushes it
// further out and makes it grow faster; Just right spaces it out at its ease;
// Hard brings it back soon and slows its growth. There is no "Again": every
// rating is a drill you did.
//
// The rating history is the source of truth: the schedule is the history
// replayed, so changing a rating you just gave (on the same session) changes
// the schedule as if you'd said that first.
import type { Assessment } from './schemas.ts'

export const START_EASE = 2.5
export const MIN_EASE = 1.3
export const MAX_EASE = 3.5
/** Ratings kept per drill. */
export const HISTORY_MAX = 50
const DAY_MS = 86_400_000

export interface Rated {
  rating: Assessment
  at: string
}

export interface Schedule {
  /** How fast the gaps grow. */
  ease: number
  /** Days until it's worth doing again. */
  interval: number
  /** Ratings so far. */
  reps: number
  /** When it's next worth doing. */
  due: string
}

const round = (n: number) => Math.round(n * 100) / 100
const clampEase = (e: number) => Math.min(MAX_EASE, Math.max(MIN_EASE, round(e)))

/** The schedule after one more rating. */
export function next(prev: Schedule | null, r: Rated): Schedule {
  const ease = prev?.ease ?? START_EASE
  const interval = prev?.interval ?? 0
  const reps = prev?.reps ?? 0
  let gap: number
  let nextEase = ease
  if (r.rating === 'hard') {
    gap = reps === 0 ? 1 : Math.max(1, interval * 1.2)
    nextEase = ease - 0.15
  } else if (r.rating === 'right') {
    gap = reps === 0 ? 1 : reps === 1 ? 3 : interval * ease
  } else {
    gap = reps === 0 ? 3 : reps === 1 ? 6 : interval * ease * 1.3
    nextEase = ease + 0.15
  }
  gap = Math.min(3650, round(gap))
  return { ease: clampEase(nextEase), interval: gap, reps: reps + 1, due: new Date(Date.parse(r.at) + gap * DAY_MS).toISOString() }
}

/** The schedule from a whole history, oldest first. */
export function replay(history: readonly Rated[]): Schedule | null {
  let s: Schedule | null = null
  for (const r of history) s = next(s, r)
  return s
}

/**
 * Adds a rating to a history: one per session (the same `at` replaces the
 * rating given for it), oldest first, the newest HISTORY_MAX kept.
 */
export function addRating(history: readonly Rated[], r: Rated): Rated[] {
  const out = history.filter((h) => h.at !== r.at)
  out.push({ rating: r.rating, at: r.at })
  out.sort((a, b) => a.at.localeCompare(b.at))
  return out.slice(-HISTORY_MAX)
}

/**
 * How much a drill wants doing now: how overdue it is, in units of its own
 * interval (0 = due now, 1 = a whole interval late, negative = not yet).
 */
export function urgency(s: Pick<Schedule, 'interval' | 'due'>, now: Date): number {
  return (now.getTime() - Date.parse(s.due)) / (Math.max(1, s.interval) * DAY_MS)
}

/**
 * A drill's rating record after one more rating: the history with it added,
 * the schedule replayed from that history, and the newest rating on top
 * (rating an older session keeps the newer one as the latest). Ratings saved
 * before the history existed start it.
 */
export function withRating<T extends Rated & { history?: Rated[] }>(prev: T | null | undefined, r: Rated): Rated & Schedule & { history: Rated[] } {
  const start = prev?.history ?? (prev ? [{ rating: prev.rating, at: prev.at }] : [])
  const history = addRating(start, r)
  const latest = history[history.length - 1]
  return { rating: latest.rating, at: latest.at, ...replay(history)!, history }
}
