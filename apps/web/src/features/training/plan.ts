// Pure helpers for training (S15–S18, S21): what a practice is made of, how
// long things are, and the days-and-minutes summary. No React, no data client.
import { scoring } from '@8bit/shared'
import type { CircuitDoc, DayDoc, ItemDoc, SessionKind, ShareDoc, WithId } from '@8bit/shared'

/** A circuit step's bounds (CircuitStep in packages/shared). */
export const STEP_MIN_SEC = 10
export const STEP_MAX_SEC = 3600
/** Used when a drill has no length of its own. */
export const DEFAULT_STEP_SEC = 60
/** Logging asks for whole minutes, up to two hours. */
export const LOG_MAX_MIN = 120

/** The minutes Log practice starts at (`?min=`): 1 unless a sensible number is given. */
export function parseMinutes(v: string | null | undefined): number {
  const n = Number(v)
  return Number.isInteger(n) && n >= 1 && n <= LOG_MAX_MIN ? n : 1
}

/** One thing to do in a practice. */
export interface PlanStep {
  itemId: string
  seconds: number
  /** Known up front when we have it; otherwise the player loads each item as it reaches it. */
  item?: WithId<ItemDoc>
  /** The circuit this drill is part of, so the player can say where you are in it. */
  circuit?: string
  /** That collection's id, for the log. */
  circuitId?: string
}

/** What the player runs. Logging practice you already did is the same thing, with no steps to play. */
export interface Plan {
  kind: SessionKind
  /** Shown in the header and saved nowhere. */
  title: string
  steps: PlanStep[]
  /** Played from a share link (its id): its drills aren't yours, so they're not rated or listed in the session. */
  fromShare?: { id: string; handle: string }
  /** Quick practice: a drill made up on the spot, just an objective. At the end you save it as a drill, or log it without one. */
  quick?: { objective: string }
  /** A collection's song: shown first, with Continue, before its drills. */
  song?: string
}

export const QUICK_ID = 'quick'
export const MAX_OBJECTIVE = 300

/** Quick practice: one drill that's only an objective (or nothing at all), not saved anywhere yet. */
export function quickPlan(objective: string): Plan {
  const o = objective.trim().slice(0, MAX_OBJECTIVE)
  const item: WithId<ItemDoc> = {
    id: QUICK_ID, owner: { kind: 'user', id: '' }, type: 'drill', title: 'Quick practice',
    ...(o ? { objective: o } : {}), tags: [], inStudio: false, visibility: 'private', createdAt: new Date().toISOString(),
  }
  return { kind: 'item', title: 'Quick practice', steps: [{ itemId: QUICK_ID, item, seconds: DEFAULT_STEP_SEC }], quick: { objective: o } }
}

/** A step's length: the item's own duration, or a minute, within what a circuit step allows. */
export function stepSeconds(item: Pick<ItemDoc, 'durationSec'> | undefined): number {
  const s = item?.durationSec || DEFAULT_STEP_SEC
  return clampStep(Math.round(s))
}

export function clampStep(sec: number): number {
  return clamp(sec, STEP_MIN_SEC, STEP_MAX_SEC)
}

export function circuitPlan(c: WithId<CircuitDoc>): Plan {
  return { kind: 'circuit', title: c.name, ...(c.song ? { song: c.song } : {}), steps: c.steps.map((s) => ({ itemId: s.itemId, seconds: s.seconds, circuit: c.name, circuitId: c.id })) }
}

export function itemPlan(item: WithId<ItemDoc>): Plan {
  return { kind: 'item', title: item.title, steps: [{ itemId: item.id, item, seconds: stepSeconds(item) }] }
}

/** A share link's drill or collection, played as it is: each drill carried along, no lookups needed. */
export function sharedPlan(shareId: string, s: ShareDoc): Plan {
  const steps = s.drills.map((d, i): PlanStep => {
    const item: WithId<ItemDoc> = {
      id: `${shareId}~${i}`, owner: { kind: 'user', id: '' }, type: 'drill', title: d.title,
      ...(d.objective ? { objective: d.objective } : {}), ...(d.text ? { text: d.text } : {}), ...(d.url ? { url: d.url } : {}), ...(d.provider ? { provider: d.provider } : {}), ...(d.song ? { song: d.song } : {}),
      tags: [], inStudio: false, visibility: 'private', createdAt: s.updatedAt,
    }
    return { itemId: item.id, item, seconds: clampStep(d.seconds ?? DEFAULT_STEP_SEC), ...(s.kind === 'collection' ? { circuit: s.title } : {}) }
  })
  return { kind: s.kind === 'drill' ? 'item' : 'circuit', title: s.title, steps, fromShare: { id: shareId, handle: s.by.handle } }
}

export function logPlan(): Plan {
  return { kind: 'log', title: 'Log practice', steps: [] }
}

/**
 * One thing chosen on Practice: a drill (or video) with the length you set,
 * or a whole circuit at its own step lengths.
 */
export type PracticePick =
  | { kind: 'item'; id: string; seconds: number }
  | { kind: 'circuit'; id: string }

const ID = /^[A-Za-z0-9_:-]{1,128}$/
const MAX_PICKS = 30

/**
 * Practice's choices in the player's URL (`/train/play?mix=`), so a reload
 * plays the same thing: `i.<id>.<seconds>` for a drill, `c.<id>` for a circuit,
 * comma separated. Ids never hold dots or commas (Id in packages/shared).
 */
export function encodeMix(picks: readonly PracticePick[]): string {
  return picks.map((p) => (p.kind === 'item' ? `i.${p.id}.${p.seconds}` : `c.${p.id}`)).join(',')
}

/** The reverse of encodeMix. Anything malformed is dropped rather than played. */
export function decodeMix(raw: string | null | undefined): PracticePick[] {
  const out: PracticePick[] = []
  for (const part of (raw ?? '').split(',')) {
    const [k, id, sec] = part.split('.')
    if (!id || !ID.test(id)) continue
    if (k === 'c' && sec === undefined) out.push({ kind: 'circuit', id })
    else if (k === 'i' && /^\d+$/.test(sec ?? '')) out.push({ kind: 'item', id, seconds: clampStep(Number(sec)) })
  }
  return out.slice(0, MAX_PICKS)
}

/**
 * The plan for a practice of several things, in the order chosen: each
 * circuit's steps in place, each drill at the length you gave it. A circuit
 * that can't be loaded is skipped. The session counts as a circuit, unless
 * it is just one drill.
 */
export function mixPlan(picks: readonly PracticePick[], circuits: ReadonlyMap<string, WithId<CircuitDoc>>): Plan {
  const steps: PlanStep[] = []
  for (const p of picks) {
    if (p.kind === 'item') steps.push({ itemId: p.id, seconds: p.seconds })
    else {
      const c = circuits.get(p.id)
      steps.push(...(c?.steps ?? []).map((s) => ({ itemId: s.itemId, seconds: s.seconds, circuit: c?.name, circuitId: c?.id })))
    }
  }
  const one = picks.length === 1 && picks[0].kind === 'item'
  const onlyCircuit = picks.length === 1 && picks[0].kind === 'circuit' ? circuits.get(picks[0].id) : undefined
  return { kind: one ? 'item' : 'circuit', title: onlyCircuit?.name ?? 'Practice', steps }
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
  return `${Math.max(1, Math.ceil(sec / 60))} min`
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
  return { days: n, minutes: Math.ceil(sec / 60) }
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
