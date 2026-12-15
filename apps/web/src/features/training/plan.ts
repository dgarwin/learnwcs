// Pure helpers for training (S15–S18, S21): what a practice is made of, how
// long things are, and the days-and-minutes summary. No React, no data client.
import { scoring, sm2 } from '@8bit/shared'
import type { CircuitDoc, DayDoc, DrillStateDoc, ItemDoc, Rating, SessionKind, WithId } from '@8bit/shared'

/** The time budgets on the picker (S15), in minutes. 1 minute is the gentle default. */
export const BUDGETS = [1, 5, 10, 20] as const
export type Budget = (typeof BUDGETS)[number]

export function parseBudget(v: string | null | undefined): Budget {
  const n = Number(v)
  return (BUDGETS as readonly number[]).includes(n) ? (n as Budget) : 1
}

/** A circuit step's bounds (CircuitStep in packages/shared). */
export const STEP_MIN_SEC = 10
export const STEP_MAX_SEC = 3600

/** One thing to do in a practice. */
export interface PlanStep {
  itemId: string
  seconds: number
  /** Known up front for smart drills; circuits load each item as they reach it. */
  item?: WithId<ItemDoc>
  /** The drill's SM-2 state, for the "Back in …" hints on the rating screen. */
  state?: DrillStateDoc
}

/** What the player runs. Logging practice you already did is the same thing, with no steps to play. */
export interface Plan {
  kind: SessionKind
  /** Shown in the header and saved nowhere. */
  title: string
  steps: PlanStep[]
  /** Only smart drills are rated: the rating is what schedules them. */
  rate: boolean
}

/** A step's length: the item's own duration, or a minute, within what a circuit step allows. */
export function stepSeconds(item: Pick<ItemDoc, 'durationSec'> | undefined): number {
  const s = item?.durationSec || sm2.DEFAULT_DRILL_SEC
  return clamp(Math.round(s), STEP_MIN_SEC, STEP_MAX_SEC)
}

/** Smart drills for a budget: the due queue, each drill at its own length, the whole thing never over the budget. */
export function smartPlan(due: { item: WithId<ItemDoc>; state?: DrillStateDoc }[], budget: Budget): Plan {
  let left = budget * 60
  const steps: PlanStep[] = []
  for (const d of due) {
    if (left <= 0) break
    const seconds = Math.min(d.item.durationSec || sm2.DEFAULT_DRILL_SEC, left)
    steps.push({ itemId: d.item.id, item: d.item, state: d.state, seconds })
    left -= seconds
  }
  return { kind: 'smart', title: 'Smart drills', steps, rate: true }
}

export function circuitPlan(c: WithId<CircuitDoc>): Plan {
  return { kind: 'circuit', title: c.name, steps: c.steps.map((s) => ({ itemId: s.itemId, seconds: s.seconds })), rate: false }
}

export function itemPlan(item: WithId<ItemDoc>): Plan {
  return { kind: 'item', title: item.title, steps: [{ itemId: item.id, item, seconds: stepSeconds(item) }], rate: false }
}

export function logPlan(): Plan {
  return { kind: 'log', title: 'Log practice', steps: [], rate: false }
}

/** 0:42, 1:00, 12:05. */
export function clock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** "1 min", "5 min", "30 sec": whole minutes when it divides, else m:ss. */
export function lengthLabel(sec: number): string {
  if (sec < 60) return `${sec} sec`
  return sec % 60 === 0 ? `${sec / 60} min` : clock(sec)
}

/** A circuit's total is the sum of its steps, always (CircuitDoc refines on it). */
export function totalSeconds(steps: readonly { seconds: number }[]): number {
  return steps.reduce((s, x) => s + x.seconds, 0)
}

/** Rounded the friendly way for the picker: "5 min" for 4:30 and above, "1 min" at least. */
export function roughMinutes(sec: number): string {
  return `${Math.max(1, Math.round(sec / 60))} min`
}

/** "Back tomorrow", "Back in 3 days", "Back in a week": when a rating brings the drill back. */
export function backIn(days: number): string {
  if (days <= 1) return 'Back tomorrow'
  if (days === 7) return 'Back in a week'
  if (days % 7 === 0 && days <= 28) return `Back in ${days / 7} weeks`
  return `Back in ${days} days`
}

/** The hint for each button on S17, from the drill's own history. */
export function ratingHints(state: DrillStateDoc | undefined, now: Date): Record<Rating, string> {
  const base = state ?? sm2.newDrillState(now)
  const hint = (r: Rating) => backIn(sm2.rate(base, r, now).intervalDays)
  return { hard: hint('hard'), right: hint('right'), easy: hint('easy') }
}

/** Days and minutes over the last 7 local days, today included. Nothing else counts as progress. */
export function lastSevenDays(days: Record<string, DayDoc>, today: string): { days: number; minutes: number } {
  let n = 0
  let sec = 0
  for (let i = 0; i < 7; i++) {
    const d = days[scoring.addDays(today, -i)]
    if (scoring.dayCounts(d)) n++
    sec += d?.seconds ?? 0
  }
  return { days: n, minutes: Math.floor(sec / 60) }
}

/** The device's timezone, so the day credit lands on the local day. */
export function deviceTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

function clamp(x: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, x))
}
