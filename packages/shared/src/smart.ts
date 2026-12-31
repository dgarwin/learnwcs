// Smart training: what the app sends the API to pick drills, what comes back,
// what's kept of each pick (to tune it later), and the two pieces of picking
// that both sides share: how much a skip counts against a drill, and the word
// match used when there's no model to ask. Both are meant to change.
import { z } from 'zod'
import { Assessment, Id } from './schemas.ts'

/** Where the drills come from: your library, or other dancers' (Discover). */
export const SmartSource = z.enum(['library', 'discover'])
export type SmartSource = z.infer<typeof SmartSource>

/** One drill the picker may choose: what it's called and tagged, how it went, how often you skipped it. */
export const SmartCandidate = z.strictObject({
  id: Id,
  title: z.string().min(1).max(100),
  tags: z.array(z.string().min(1).max(24)).max(10),
  from: SmartSource,
  skips: z.number().int().min(0).max(10000),
  feel: Assessment.optional(),
  /** Days since you last did it; missing if never. */
  daysAgo: z.number().int().min(0).max(100000).optional(),
})
export type SmartCandidate = z.infer<typeof SmartCandidate>

export const SMART_ASK_MAX = 300
export const SMART_CANDIDATES_MAX = 150
export const SMART_PICKS = 3

/**
 * POST /smart/pick. `ask`: what you want to train, in your words; the API picks
 * from `candidates`. `decide`: the app already chose (Decide for me) and the
 * API only keeps a record of it.
 */
export const SmartPickReq = z.discriminatedUnion('mode', [
  z.strictObject({
    mode: z.literal('ask'),
    source: SmartSource,
    ask: z.string().trim().min(1).max(SMART_ASK_MAX),
    candidates: z.array(SmartCandidate).min(1).max(SMART_CANDIDATES_MAX),
  }),
  z.strictObject({
    mode: z.literal('decide'),
    source: SmartSource,
    given: z.array(z.strictObject({ id: Id, title: z.string().min(1).max(100), from: SmartSource })).max(SMART_PICKS),
  }),
])
export type SmartPickReq = z.infer<typeof SmartPickReq>

/** How the drills were chosen: the model, the word match (no model, or it failed), or the app (Decide for me). */
export const SmartHow = z.enum(['model', 'words', 'decide'])
export type SmartHow = z.infer<typeof SmartHow>

export const SmartPickRes = z.strictObject({
  /** This pick's record, so a skip in the session can be tied to it. */
  pickId: Id,
  ids: z.array(Id).max(SMART_PICKS),
  how: SmartHow,
  /** One short line on why, when the model gave one. */
  why: z.string().max(300).optional(),
})
export type SmartPickRes = z.infer<typeof SmartPickRes>

/** smartPicks/{id}, written by the API only: what someone asked for and what they were given. */
export interface SmartPickDoc {
  uid: string
  mode: 'ask' | 'decide'
  source: SmartSource
  ask?: string
  candidates: number
  given: { id: string; title: string; from: SmartSource }[]
  how: SmartHow
  model?: string
  promptVersion?: string
  why?: string
  ms?: number
  /** Drills skipped in the session that followed, in order. */
  skipped?: string[]
  at: string
}

/** POST /smart/skip: you skipped this drill in a Smart training session (from this pick). */
export const SmartSkipReq = z.strictObject({ id: Id, pickId: Id.optional() })
export type SmartSkipReq = z.infer<typeof SmartSkipReq>
/** GET /smart/skips: how many times you skipped each drill in Smart training. */
export const SmartSkipsRes = z.strictObject({ skips: z.record(z.string(), z.number().int().min(0)) })
export type SmartSkipsRes = z.infer<typeof SmartSkipsRes>
/** smartSkips/{uid}, written by the API only. */
export interface SmartSkipsDoc {
  counts: Record<string, number>
}

/**
 * How likely a drill is to be given, from how often you skipped it: 1 never
 * skipped, halving with each skip. Change this to tune it.
 */
export function skipWeight(skips: number): number {
  return 1 / 2 ** Math.max(0, skips)
}

const words = (s: string) => s.toLowerCase().replace(/#/g, ' ').split(/[^a-z0-9]+/).filter((w) => w.length > 1)

/**
 * The word match: drills whose tags and name share words with what you asked
 * for (a tag counts more), less likely the more you skipped them. Nothing in
 * common: not picked.
 */
export function wordPick(ask: string, candidates: readonly SmartCandidate[], n = SMART_PICKS): string[] {
  const want = new Set(words(ask))
  const stem = (w: string) => w.replace(/(ing|es|s)$/, '')
  const wantStems = new Set([...want].map(stem))
  const score = (c: SmartCandidate) => {
    let s = 0
    for (const t of c.tags.flatMap(words)) if (want.has(t) || wantStems.has(stem(t))) s += 3
    for (const w of words(c.title)) if (want.has(w) || wantStems.has(stem(w))) s += 2
    return s * skipWeight(c.skips)
  }
  return candidates
    .map((c) => ({ c, s: score(c) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.c.id)
}
