// WS-ANALYTICS: what POST /analytics accepts. Only these event names, each
// with its own strict set of props, so nothing outside the list (no email,
// no coordinates, no free text) gets through. The one free-text field is the
// optional note on `feedback` (at most 280 characters), and even that is
// refused if it looks like an email address or a pair of coordinates.
//
// The web app keeps the same names in apps/web/src/analytics/events.ts; a test
// (services/api/test/analytics.test.ts) checks the two lists match.
import { z } from 'zod'

/** The journey funnel, in order (PLAN.md "Measuring"). Each is sent at most once per user. */
export const FUNNEL_STEPS = [
  'link_opened',
  'character_made',
  'account',
  'first_visit',
  'first_share',
  'first_scan',
  'day2_return',
  'day7_return',
] as const
export type FunnelStep = (typeof FUNNEL_STEPS)[number]

/** Every name the collector takes: the funnel plus the one-question feedback. */
export const EVENT_NAMES = [...FUNNEL_STEPS, 'feedback'] as const
export type EventName = (typeof EVENT_NAMES)[number]

/** How the player first reached the app: someone's link or QR code, an event poster, or straight in. */
export const ENTRIES = ['friend', 'poster', 'direct'] as const
export type Entry = (typeof ENTRIES)[number]

export const FEEDBACK_CHOICES = ['loving_it', 'pretty_good', 'finding_my_feet', 'not_for_me_yet'] as const
export const NOTE_MAX = 280
export const BATCH_MAX = 50

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/
// Two decimals with 3+ places separated by a comma or space: "38.9072, -77.0369".
const COORDS = /-?\d{1,3}\.\d{3,}\s*[,; ]\s*-?\d{1,3}\.\d{3,}/

/** Text that looks like an email address or a latitude/longitude pair. */
export function looksPrivate(s: string): boolean {
  return EMAIL.test(s) || COORDS.test(s)
}

/** A short machine word (kind, method, outcome): never free text. */
const Token = z.string().regex(/^[a-z][a-z0-9_-]{0,23}$/)

const props = <T extends z.ZodRawShape>(shape: T) => z.strictObject(shape)
const base = { at: z.iso.datetime({ offset: true }), entry: z.enum(ENTRIES) }

const Note = z
  .string()
  .trim()
  .max(NOTE_MAX)
  .refine((s) => !looksPrivate(s), 'the note looks like it has an email address or a location in it')

export const AnalyticsEvent = z.discriminatedUnion('name', [
  z.strictObject({ name: z.literal('link_opened'), ...base, props: props({ via: z.enum(['link', 'qr']).optional() }).optional() }),
  z.strictObject({ name: z.literal('character_made'), ...base, props: props({ role: z.enum(['lead', 'follow', 'both']).optional() }).optional() }),
  z.strictObject({ name: z.literal('account'), ...base, props: props({ method: z.enum(['google', 'email']).optional() }).optional() }),
  z.strictObject({ name: z.literal('first_visit'), ...base, props: props({ friend: z.boolean().optional() }).optional() }),
  z.strictObject({ name: z.literal('first_share'), ...base, props: props({ what: Token.optional(), how: Token.optional() }).optional() }),
  z.strictObject({ name: z.literal('first_scan'), ...base, props: props({ side: z.enum(['received', 'given']), kind: z.enum(['user', 'event']).optional() }) }),
  z.strictObject({ name: z.literal('day2_return'), ...base, props: props({ day: z.int().min(2).max(100_000) }) }),
  z.strictObject({ name: z.literal('day7_return'), ...base, props: props({ day: z.int().min(7).max(100_000) }) }),
  z.strictObject({
    name: z.literal('feedback'), ...base,
    props: props({ choice: z.enum(FEEDBACK_CHOICES), note: Note.optional(), sessions: z.int().min(0).max(100_000).optional() }),
  }),
])
export type AnalyticsEvent = z.infer<typeof AnalyticsEvent>

export const AnalyticsBatch = z.strictObject({ events: z.array(AnalyticsEvent).min(1).max(BATCH_MAX) })
export type AnalyticsBatch = z.infer<typeof AnalyticsBatch>

export interface AnalyticsRes {
  ok: true
  /** Events written. */
  accepted: number
  /** Events dropped because this user already sent that one. */
  duplicates: number
}

/** One row of the BigQuery table analytics.events (infra/modules/analytics). */
export interface EventRow {
  /** Firebase uid from the ID token: pseudonymous, never an email. */
  uid: string
  name: EventName
  /** When it happened on the device. */
  ts: string
  /** When the collector took it. The table is partitioned by this. */
  received_at: string
  entry: Entry
  /** The event's props as a JSON string (BigQuery JSON column). */
  props: string
}
