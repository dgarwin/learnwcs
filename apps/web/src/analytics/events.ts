// WS-ANALYTICS: the events the app sends to the collector (POST /analytics).
// The api keeps the same lists, with zod schemas, in
// services/api/src/routes/analyticsEvents.ts; a test there checks they match.
// No imports, so both sides (and tests) can load it cheaply.

/** The journey funnel, in order. Each is sent at most once per user. */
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

export const EVENT_NAMES = [...FUNNEL_STEPS, 'feedback'] as const
export type EventName = (typeof EVENT_NAMES)[number]

/** How the player first reached the app. */
export const ENTRIES = ['friend', 'poster', 'direct'] as const
export type Entry = (typeof ENTRIES)[number]

export const FEEDBACK_CHOICES = ['loving_it', 'pretty_good', 'finding_my_feet', 'not_for_me_yet'] as const
export type FeedbackChoice = (typeof FEEDBACK_CHOICES)[number]

export const NOTE_MAX = 280
export const BATCH_MAX = 50

export type EventProps = Record<string, string | number | boolean>

/** One event on its way to the collector. `uid` is unset until someone is signed in. */
export interface CollectedEvent {
  name: EventName
  at: string
  entry: Entry
  props?: EventProps
  uid?: string
}

/** The entry route from the first path the app was opened on. */
export function entryFor(pathname: string): Entry {
  if (/^\/u\/[^/]+/.test(pathname)) return 'friend'
  if (/^\/e\/[^/]+/.test(pathname)) return 'poster'
  return 'direct'
}

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g
const COORDS = /-?\d{1,3}\.\d{3,}\s*[,; ]\s*-?\d{1,3}\.\d{3,}/g

/**
 * A feedback note as it may be sent: trimmed, at most 280 characters, with
 * anything that looks like an email address or a location taken out (the
 * collector refuses those).
 */
export function cleanNote(note: string): string {
  return note.replace(EMAIL, '…').replace(COORDS, '…').trim().slice(0, NOTE_MAX)
}

/**
 * Which day since the account was made, counting that day as day 1, in the
 * phone's own time zone. Day 2 is any later calendar day.
 */
export function accountDay(createdAt: string | Date, now: Date): number {
  const c = new Date(createdAt)
  const start = Date.UTC(c.getFullYear(), c.getMonth(), c.getDate())
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.floor((today - start) / 86_400_000) + 1
}
