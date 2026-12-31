// Smart training: what you type becomes filters (the API asks a model, or
// matches words), the drills that fit are listed, the top ones ticked, and
// what you start is kept with what you asked, to tune it later. Also how much
// a skip counts against a drill. All of it is meant to change.
import { z } from 'zod'
import { Id } from './schemas.ts'

/** Where the drills come from: your library, or other dancers' (Discover). */
/** Where a drill came from; `both`: Smart practice looks in your library and Discover. */
export const SmartSource = z.enum(['library', 'discover', 'both'])
export type SmartSource = z.infer<typeof SmartSource>

/** How a drill felt last time, or never rated (new to you). */
export const SmartFeel = z.enum(['hard', 'right', 'easy', 'new'])
export type SmartFeel = z.infer<typeof SmartFeel>
export const SMART_FEELS: readonly SmartFeel[] = SmartFeel.options

/**
 * Smart training's filters: drills with any of these tags, that felt any of
 * these ways. Empty means any. You can always set them yourself; what you type
 * fills them in.
 */
export const SmartFilters = z.strictObject({
  tags: z.array(z.string().min(1).max(24)).max(20),
  feel: z.array(SmartFeel).max(4),
})
export type SmartFilters = z.infer<typeof SmartFilters>

export const SMART_ASK_MAX = 140
export const SMART_TAGS_MAX = 200
export const SMART_PICKS = 3

/**
 * POST /smart/pick. `ask`: what you want to train, in your words, and the tags
 * your drills have; the API turns it into filters. `start`: you hit OK on
 * these drills (and these filters): the record of what was given, added to the
 * ask's record when there was one.
 */
export const SmartPickReq = z.discriminatedUnion('mode', [
  z.strictObject({
    mode: z.literal('ask'),
    source: SmartSource,
    ask: z.string().trim().min(1).max(SMART_ASK_MAX),
    tags: z.array(z.string().min(1).max(24)).max(SMART_TAGS_MAX),
  }),
  z.strictObject({
    mode: z.literal('start'),
    source: SmartSource,
    pickId: Id.optional(),
    filters: SmartFilters,
    /** How many drills fit the filters. */
    shown: z.number().int().min(0).max(100000),
    given: z.array(z.strictObject({ id: Id, title: z.string().min(1).max(100), from: SmartSource })).min(1).max(30),
  }),
])
export type SmartPickReq = z.infer<typeof SmartPickReq>

/** How the filters were filled in: the model, or the word match (no model, or it failed). */
export const SmartHow = z.enum(['model', 'words'])
export type SmartHow = z.infer<typeof SmartHow>

export const SmartPickRes = z.strictObject({
  /** This pick's record, so OK and a skip in the session can be tied to it. */
  pickId: Id,
  /** ask: the filters to fill in. start: what was kept. */
  filters: SmartFilters,
  how: SmartHow.optional(),
  /** One short line on what was understood, when the model gave one. */
  why: z.string().max(300).optional(),
})
export type SmartPickRes = z.infer<typeof SmartPickRes>

/** smartPicks/{id}, written by the API only: what someone asked for, the filters, and what they started. */
export interface SmartPickDoc {
  uid: string
  source: SmartSource
  ask?: string
  /** What the ask was turned into. */
  filled?: SmartFilters
  how?: SmartHow
  model?: string
  promptVersion?: string
  why?: string
  ms?: number
  /** At OK: the filters then (after any changes) and the drills started. */
  filters?: SmartFilters
  shown?: number
  given?: { id: string; title: string; from: SmartSource }[]
  startedAt?: string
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
const stem = (w: string) => w.replace(/(ings?|es|s)$/, '')

const FEEL_WORDS: Record<Exclude<SmartFeel, 'new'> | 'new', string[]> = {
  hard: ['hard', 'harder', 'difficult', 'tough', 'struggle', 'struggling', 'weak', 'trouble', 'bad'],
  right: [],
  easy: ['easy', 'easier', 'warm', 'warmup', 'relax', 'chill', 'gentle'],
  new: ['new', 'never', 'fresh', 'untried'],
}

/**
 * The word match: the tags that share a word with what you wrote (a tag of
 * several words, any of them), and the feel words in it (hard, easy, new...).
 * Used when there's no model, or it fails.
 */
export function wordFilters(ask: string, tags: readonly string[]): SmartFilters {
  const said = words(ask)
  const want = new Set([...said, ...said.map(stem)])
  const pickTags = [...new Set(tags)].filter((t) => words(t).some((w) => want.has(w) || want.has(stem(w))))
  const feel = SMART_FEELS.filter((f) => FEEL_WORDS[f].some((w) => want.has(w)))
  return { tags: pickTags.slice(0, 20), feel }
}

/** Keeps only tags that exist (matched case and # aside) and feels once each. */
export function cleanFilters(f: SmartFilters, tags: readonly string[]): SmartFilters {
  const norm = (t: string) => t.trim().replace(/^#+/, '').toLowerCase()
  const known = new Map(tags.map((t) => [norm(t), t]))
  return {
    tags: [...new Set(f.tags.map((t) => known.get(norm(t))).filter((t): t is string => !!t))].slice(0, 20),
    feel: [...new Set(f.feel)].filter((x) => SMART_FEELS.includes(x)),
  }
}
