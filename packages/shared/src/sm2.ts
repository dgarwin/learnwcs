// Smart drills: a small variant of SM-2 (the Anki scheduler).
//
// The three buttons map to SM-2 qualities: Hard = 3, Just right = 4, Easy = 5.
// Hard counts as a lapse: the drill comes back tomorrow and its reps restart.
// Nothing here ever punishes skipping a day: a drill that is overdue simply
// stays first in the queue.
import type { DrillStateDoc, Rating } from './types.ts'

export const QUALITY: Record<Rating, 3 | 4 | 5> = { hard: 3, right: 4, easy: 5 }
export const MIN_EASE = 1.3
export const MAX_EASE = 3.5
export const START_EASE = 2.5
export const MAX_INTERVAL_DAYS = 365
/** Used when a drill has no duration of its own. */
export const DEFAULT_DRILL_SEC = 60

const DAY_MS = 86_400_000

export function newDrillState(now: Date): DrillStateDoc {
  return { ease: START_EASE, intervalDays: 0, reps: 0, due: now.toISOString(), lastRating: null }
}

/** The next state after rating a drill at time `now`. Pure. */
export function rate(prev: DrillStateDoc, rating: Rating, now: Date): DrillStateDoc {
  const q = QUALITY[rating]
  const ease = clamp(prev.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)), MIN_EASE, MAX_EASE)
  let reps: number
  let intervalDays: number
  if (rating === 'hard') {
    reps = 0
    intervalDays = 1
  } else {
    reps = prev.reps + 1
    if (reps === 1) intervalDays = rating === 'easy' ? 2 : 1
    else if (reps === 2) intervalDays = rating === 'easy' ? 5 : 3
    else intervalDays = Math.round(Math.max(1, prev.intervalDays) * ease * (rating === 'easy' ? 1.3 : 1))
  }
  intervalDays = Math.min(MAX_INTERVAL_DAYS, Math.max(1, intervalDays))
  return {
    ease: round2(ease),
    intervalDays,
    reps,
    due: new Date(now.getTime() + intervalDays * DAY_MS).toISOString(),
    lastRating: rating,
  }
}

export interface QueueCandidate {
  itemId: string
  /** Missing means the drill has never been practised: due now. */
  state?: DrillStateDoc
  durationSec?: number
}

/**
 * The smart-drill queue for a time budget: soonest due first (overdue drills
 * first), trimmed to fit the budget. Always returns at least one drill when
 * any exist, so even a 1-minute session has something to do.
 */
export function dueQueue<T extends QueueCandidate>(drills: T[], budgetSec: number, now: Date): T[] {
  const dueAt = (d: T) => (d.state ? Date.parse(d.state.due) : now.getTime())
  const sorted = [...drills].sort((a, b) => dueAt(a) - dueAt(b) || a.itemId.localeCompare(b.itemId))
  const out: T[] = []
  let used = 0
  for (const d of sorted) {
    const len = d.durationSec ?? DEFAULT_DRILL_SEC
    if (out.length > 0 && used + len > budgetSec) continue
    out.push(d)
    used += len
  }
  return out
}

function clamp(x: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, x))
}
function round2(x: number) {
  return Math.round(x * 100) / 100
}
