// What POST /analytics/activity accepts: how the app is used, as a short
// allowlist of product events with strict props (counts, kinds, ids), so
// nothing else gets through: no free text, no email, no coordinates.
// Unlike the funnel (analyticsEvents.ts), these repeat: every app open,
// every session. The web app keeps the same list in
// apps/web/src/analytics/activity.ts; a test checks the two match.
//
// Cheap by design: the phone batches (up to 50 a request, every 30 s or when
// it is hidden) and caps itself per day; the table is partitioned by day,
// clustered by name and expires old days (infra/modules/analytics).
import { z } from 'zod'
import { Provider } from '@8bit/shared'

export const ACTIVITY_NAMES = [
  'app_open',
  'screen',
  'practice_start',
  'session_done',
  'drill_rated',
  'drill_saved',
  'circuit_saved',
  'friend_added',
  'share',
] as const
export type ActivityName = (typeof ACTIVITY_NAMES)[number]

/** The screens, by route: a fixed list, never a path with an id in it. */
export const SCREENS = [
  'train', 'practice', 'play', 'library', 'library_add', 'circuit', 'circuit_new', 'drill',
  'friends', 'friends_search', 'studio', 'event', 'ranks', 'settings', 'scan', 'find', 'start', 'other',
] as const

export const ACTIVITY_BATCH_MAX = 50

const Id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)
const Count = z.int().min(0).max(1000)
const props = <T extends z.ZodRawShape>(shape: T) => z.strictObject(shape)
const base = {
  at: z.iso.datetime({ offset: true }),
  /** A random id per app open, so a visit's events group together. */
  session: z.string().regex(/^[a-z0-9]{8,24}$/),
}

export const ActivityEvent = z.discriminatedUnion('name', [
  z.strictObject({ name: z.literal('app_open'), ...base, props: props({ installed: z.boolean(), signedIn: z.boolean() }) }),
  z.strictObject({ name: z.literal('screen'), ...base, props: props({ screen: z.enum(SCREENS) }) }),
  z.strictObject({ name: z.literal('practice_start'), ...base, props: props({ drills: Count, circuits: Count, seconds: z.int().min(0).max(21600) }) }),
  z.strictObject({ name: z.literal('session_done'), ...base, props: props({ kind: z.enum(['circuit', 'item', 'log']), seconds: z.int().min(0).max(21600), drills: Count }) }),
  z.strictObject({ name: z.literal('drill_rated'), ...base, props: props({ drill: Id, rating: z.enum(['easy', 'right', 'hard']) }) }),
  z.strictObject({ name: z.literal('drill_saved'), ...base, props: props({ provider: z.union([Provider, z.literal('none')]), edit: z.boolean() }) }),
  z.strictObject({ name: z.literal('circuit_saved'), ...base, props: props({ steps: Count, published: z.boolean(), edit: z.boolean() }) }),
  z.strictObject({ name: z.literal('friend_added'), ...base, props: props({ via: z.enum(['qr', 'link', 'nearby', 'first']) }) }),
  z.strictObject({ name: z.literal('share'), ...base, props: props({ what: z.enum(['studio', 'drill', 'circuit', 'practice', 'board', 'event', 'other']) }) }),
])
export type ActivityEvent = z.infer<typeof ActivityEvent>

export const ActivityBatch = z.strictObject({ events: z.array(ActivityEvent).min(1).max(ACTIVITY_BATCH_MAX) })
export type ActivityBatch = z.infer<typeof ActivityBatch>

/** A row in analytics.activity. */
export interface ActivityRow {
  uid: string
  name: ActivityName
  session: string
  /** When it happened on the device. */
  ts: string
  /** When the collector took it: the partition column. */
  received_at: string
  /** The event's props as a JSON string (BigQuery JSON column). */
  props: string
}

export interface ActivityRes {
  ok: true
  accepted: number
}
