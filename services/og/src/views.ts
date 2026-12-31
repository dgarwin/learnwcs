// Plain data for each picture and page, built from the store. A view holds
// everything a render depends on, so its hash is the image's ETag.
import type { DanceMove, EventDoc, Role, ShareDoc, SpriteLook } from '@8bit/shared'
import type { Room } from '@8bit/shared'
import { calendar, monthName, monthStats } from '../../../apps/web/src/features/ranks/progress.ts'
import type { Board, Dancer, Practice, Shelf } from './store.ts'

export const BRAND = 'WCS Trainer'

export interface CardView {
  kind: 'card'
  name: string
  /** "Follows · DC" */
  meta: string
  bubble: string
  sprite: SpriteLook
  /** Their move, drawn as its still frame (SHARE_POSE). */
  move?: DanceMove
  room: Room
  shelf: Shelf
  cta: string
  /** The QR code's target, an absolute URL. */
  url: string
}

export interface StudioView {
  kind: 'studio'
  name: string
  meta: string
  bubble: string
  sprite: SpriteLook
  /** Their move, drawn as its still frame (SHARE_POSE). */
  move?: DanceMove
  room: Room
  shelf: Shelf
  url: string
}

export interface BoardView {
  kind: 'board'
  /** "WCS TRAINER · DECEMBER" */
  kicker: string
  headline: string
  /** People who trained in the last 4 weeks, in board order: the podium, then numbered. Top 10. */
  rows: { name: string; days: number; sprite: SpriteLook; move?: DanceMove }[]
  /** Friends with nothing logged yet: named, never ranked (as on the app's board). */
  warming: string[]
  join: string
  url: string
}

/** "Me": one dancer's practice this month, for their story. */
export interface MeView {
  kind: 'me'
  /** "WCS TRAINER · DECEMBER" */
  kicker: string
  headline: string
  name: string
  sprite: SpriteLook
  /** Their move, drawn as its still frame (SHARE_POSE). */
  move?: DanceMove
  stats: [number, string][]
  url: string
}

/** A shared drill or collection (/shared/:id): what it is, its drills, who shared it, and a code to open it. */
export interface SharedView {
  kind: 'shared'
  what: 'drill' | 'collection'
  kicker: string
  title: string
  /** "5 drills" for a collection; for a drill, the start of how to do it. */
  lede: string
  /** A collection's first five drills. */
  names: string[]
  /** How many more drills it has after those. */
  more: number
  by: { name: string; sprite: SpriteLook; move?: DanceMove }
  url: string
}

export type View = CardView | StudioView | BoardView | MeView | SharedView

const ROLE_WORD: Record<Role, string> = { lead: 'Leads', follow: 'Follows', both: 'Leads and follows' }

/** "dc" → "DC", "new-york" → "New York". */
export function sceneLabel(scene: string): string {
  if (scene.length <= 3) return scene.toUpperCase()
  return scene.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

/** The host and path of a URL, for printing under a QR code: "trainwcs.com/u/maya". */
export const shortUrl = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

export const profileUrl = (origin: string, handle: string) => `${origin}/u/${handle}`
export const eventUrl = (origin: string, eventId: string) => `${origin}/e/${eventId}`
export const sharedUrl = (origin: string, shareId: string) => `${origin}/shared/${encodeURIComponent(shareId)}`

/** How many drill names a collection's picture lists. */
export const SHARED_NAMES = 5

export function sharedView(shareId: string, s: ShareDoc, origin: string): SharedView {
  const n = s.drills.length
  const collection = s.kind === 'collection'
  const text = (s.drills[0]?.text ?? '').replace(/\s+/g, ' ').trim()
  return {
    kind: 'shared',
    what: s.kind,
    kicker: `${BRAND.toUpperCase()} · ${collection ? 'A COLLECTION' : 'A DRILL'}`,
    title: s.title,
    lede: collection ? `${n} ${n === 1 ? 'drill' : 'drills'}` : text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text,
    names: collection ? s.drills.slice(0, SHARED_NAMES).map((d) => d.title) : [],
    more: collection ? Math.max(0, n - SHARED_NAMES) : 0,
    by: { name: s.by.name, sprite: s.by.sprite, ...(s.by.move ? { move: s.by.move } : {}) },
    url: sharedUrl(origin, shareId),
  }
}

export function cardView(d: Dancer, shelf: Shelf, origin: string): CardView {
  const u = d.user
  return {
    kind: 'card',
    name: u.displayName,
    meta: `${ROLE_WORD[u.role]} · ${sceneLabel(u.homeScene)}`,
    bubble: u.catchphrase,
    sprite: u.sprite,
    ...(u.move ? { move: u.move } : {}),
    room: u.studio.room,
    shelf,
    cta: `Add me on ${BRAND}`,
    url: profileUrl(origin, u.handle),
  }
}

export function studioView(d: Dancer, shelf: Shelf, origin: string): StudioView {
  const u = d.user
  return {
    kind: 'studio',
    name: `${u.displayName}'s studio`,
    meta: `${ROLE_WORD[u.role]} · ${sceneLabel(u.homeScene)}`,
    bubble: u.catchphrase,
    sprite: u.sprite,
    ...(u.move ? { move: u.move } : {}),
    room: u.studio.room,
    shelf,
    url: profileUrl(origin, u.handle),
  }
}

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']

/** On the board's podium and numbers only once you have practiced in the window, like the app's splitBoard. */
const trained = (r: { days28: number; minutes28: number }) => r.days28 > 0 || r.minutes28 > 0

/** The share board (S24): training days only, top 10. */
export function boardView(b: Board, origin: string): BoardView {
  const ranked = b.rows.filter(trained)
  const total = b.rows.reduce((n, r) => n + r.days28, 0)
  const days = `${total} ${total === 1 ? 'day' : 'days'}`
  let who: string
  let join: string
  let url: string
  if (b.owner && b.scope.startsWith('local-')) {
    who = 'Dancers near me'
    join = 'Come dance with us'
    url = profileUrl(origin, b.owner.user.handle)
  } else if (b.owner) {
    who = 'Our crew'
    join = 'Join our crew'
    url = profileUrl(origin, b.owner.user.handle)
  } else if (b.scope.startsWith('scene:')) {
    who = `The ${sceneLabel(b.scope.slice(6))} scene`
    join = 'Join the scene'
    url = `${origin}/`
  } else {
    who = `${BRAND} dancers`
    join = 'Come dance with us'
    url = `${origin}/`
  }
  const month = MONTHS[new Date(b.updatedAt).getUTCMonth()] ?? ''
  return {
    kind: 'board',
    kicker: `${BRAND.toUpperCase()} · ${month}`,
    headline: `${who} practiced ${days} in the last 4 weeks`,
    rows: ranked.slice(0, 10).map((r) => ({ name: r.displayName, days: r.days28, sprite: r.sprite, ...(r.move ? { move: r.move } : {}) })),
    warming: b.rows.filter((r) => !trained(r)).map((r) => r.displayName),
    join,
    url,
  }
}

/** The headline on the Me picture, the same words the app uses. */
export const meHeadline = (days: number) => `I practiced ${days} ${days === 1 ? 'day' : 'days'} this month`

/** "Me" (S24): days and drills this month and drills this week, as of `day` (the dancer's local today). */
export function meView(p: Practice, day: string, origin: string): MeView {
  const month = monthStats(p.days, day, p.drills)
  const week = calendar(p.days, day, 1, p.drills).at(-1)?.drills ?? 0
  return {
    kind: 'me',
    kicker: `${BRAND.toUpperCase()} · ${monthName(day)}`,
    headline: meHeadline(month.days),
    name: p.owner.user.displayName,
    sprite: p.owner.user.sprite,
    ...(p.owner.user.move ? { move: p.owner.user.move } : {}),
    stats: [[month.days, 'days this month'], [month.drills, month.drills === 1 ? 'drill this month' : 'drills this month'], [week, week === 1 ? 'drill this week' : 'drills this week']],
    url: profileUrl(origin, p.owner.user.handle),
  }
}

// ---------- text for the link previews ----------

export function profileMeta(d: Dancer) {
  const u = d.user
  const scene = sceneLabel(u.homeScene)
  const role = ROLE_WORD[u.role].toLowerCase()
  const quote = u.catchphrase ? `“${u.catchphrase}” ` : ''
  return {
    title: `${u.displayName} (@${u.handle}) on ${BRAND}`,
    description: `${quote}${u.displayName} ${role} in ${scene}. Add ${u.displayName} to your world and make your own pixel dancer.`,
    alt: `${u.displayName}'s pixel dancer in their studio, with a QR code to add them`,
  }
}

const DAY_WORD: Record<string, string> = { MO: 'Mondays', TU: 'Tuesdays', WE: 'Wednesdays', TH: 'Thursdays', FR: 'Fridays', SA: 'Saturdays', SU: 'Sundays' }

/** "Thursdays 20:00–23:30" from the event's RRULE and times. */
export function eventWhen(e: EventDoc): string {
  const byday = /BYDAY=([A-Z,]+)/.exec(e.schedule)?.[1]
  const days = byday ? byday.split(',').map((d) => DAY_WORD[d] ?? d).join(' and ') : ''
  return `${days ? `${days} ` : ''}${e.startTime}–${e.endTime}`
}

export function eventMeta(e: EventDoc) {
  return {
    title: `${e.name} on ${BRAND}`,
    description: `${eventWhen(e)} at ${e.venue}. Add it to your world on ${BRAND} and see who's dancing.`,
    alt: `${e.name}: a pixel dance studio with a QR code to add it`,
  }
}

/** The event's link image is a dance card for the event. */
export function eventCardView(eventId: string, e: EventDoc, origin: string): CardView {
  return {
    kind: 'card',
    name: e.name,
    meta: `${eventWhen(e)} · ${sceneLabel(e.scene)}`,
    bubble: e.venue,
    sprite: e.sprite ?? { skin: '#c68642', hair: '#1b1b1f', hairLong: false, top: '#ffc94a', bottom: '#1d1d22', shoes: '#f5f0e6' },
    room: 'loft',
    shelf: ['book'],
    cta: `Add it on ${BRAND}`,
    url: eventUrl(origin, eventId),
  }
}

export const GENERIC_META = {
  title: BRAND,
  description: 'A cozy pixel world for the West Coast Swing scene: make a dancer, swap codes, practice a drill a day.',
  alt: `${BRAND}: a pixel dancer in a cozy studio`,
}
