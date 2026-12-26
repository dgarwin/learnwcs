// The og service (TECH_DESIGN.md section 4): share pictures and link previews.
//
//   GET /img/card/:handle.png     the dance card (S8)
//   GET /img/studio/:handle.png   a studio with its owner (by handle, like the card: WS-LAUNCH)
//   GET /img/board/:scope.png     a leaderboard's top 10 (S24): global, scene:<id> or friends-<shareId>
//                                 (an opaque id from the api's POST /share/ids, never a uid: WS-LAUNCH)
//   GET /img/event/:eventId.png   an event's card (the /e/ link image)
//   GET /img/shared/:shareId.png  a shared drill or collection: its drills, who shared it, a code to open it
//   GET /img/brand.png            the generic picture
//     ?size=link (1200×630, the default) or ?size=story (1080×1920)
//   GET /u/:handle, /og/u/:handle  the app's index.html with Open Graph tags
//   GET /e/:eventId, /og/e/:eventId
//   GET any other /u/*, /e/*, /og/* path: the app shell with generic tags
//
// Firebase Hosting rewrites /u/**, /e/**, /og/** and /img/** here without
// stripping the prefix (see firebase.json).
import { scoring } from '@8bit/shared'
import { Hono, type Context } from 'hono'
import { contentHash, RenderCache } from './cache.ts'
import { resolveDeps, type Deps, type DepsInput } from './deps.ts'
import { fallbackShell, injectTags, ogTags, type OgTags } from './html.ts'
import type { Size } from './render/layouts.ts'
import { renderPng } from './render/render.ts'
import {
  boardView, BRAND, cardView, eventCardView, eventMeta, eventUrl, GENERIC_META, meView, profileMeta, profileUrl, sharedView, studioView,
  type CardView, type View,
} from './views.ts'

/**
 * Re-checked every time: boards, cards and studios change the moment someone
 * practices or changes their look, and a stale picture shows the old dancer.
 * The ETag (a hash of what's drawn) makes the re-check a cheap 304.
 */
export const IMAGE_CACHE_CONTROL = 'public, no-cache'
/** Pages are short-lived: the shell names hashed assets that a new deploy replaces. */
export const PAGE_CACHE_CONTROL = 'public, max-age=0, s-maxage=300'

const KINDS = ['card', 'studio', 'board', 'event', 'me', 'shared'] as const
type Kind = (typeof KINDS)[number]

export function brandView(origin: string): CardView {
  return {
    kind: 'card',
    name: BRAND,
    meta: 'West Coast Swing, a drill a day',
    bubble: 'Come dance with us!',
    sprite: { skin: '#e0a878', hair: '#4a2a17', hairLong: false, top: '#ff7a66', bottom: '#26324f', shoes: '#f5f0e6' },
    room: 'den',
    shelf: ['book', 'drill', 'drill'],
    cta: 'Make your own dancer',
    url: `${origin}/`,
  }
}

/** The view for one picture, or undefined when there is no such thing. */
async function viewFor(deps: Deps, kind: Kind, id: string, day?: string): Promise<View | undefined> {
  const { store, origin } = deps
  if (kind === 'me') {
    const today = localToday(day, deps.now())
    const p = await store.practice(id, scoring.addDays(today, -40))
    return p && meView(p, today, origin)
  }
  if (kind === 'card') {
    const d = await store.dancerByHandle(id)
    return d && cardView(d, await store.studioShelf(d.uid), origin)
  }
  if (kind === 'studio') {
    // WS-LAUNCH: by handle, so uids are not a way in.
    const d = await store.dancerByHandle(id)
    return d && studioView(d, await store.studioShelf(d.uid), origin)
  }
  if (kind === 'shared') {
    // Only what the link page itself shows anyone: the share's own copy.
    const s = await store.share(id)
    return s && sharedView(id, s, origin)
  }
  if (kind === 'board') {
    const b = await store.board(id)
    return b && boardView(b, origin)
  }
  const e = await store.event(id)
  return e && eventCardView(id, e, origin)
}

/**
 * The dancer's today for the Me picture: the app sends its local day; anything
 * missing, malformed or more than a day from the server's UTC day is ignored.
 */
export function localToday(day: string | undefined, now: Date): string {
  const utc = now.toISOString().slice(0, 10)
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return utc
  return day >= scoring.addDays(utc, -1) && day <= scoring.addDays(utc, 1) ? day : utc
}

const imageKey = (v: View, size: Size) => contentHash({ v, size })

/** True when If-None-Match names this ETag (or is *). */
function matches(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false
  return ifNoneMatch.split(',').some((t) => {
    const tag = t.trim()
    return tag === '*' || tag === etag || tag === `W/${etag}`
  })
}

export function createApp(input: DepsInput | string = {}) {
  const deps = resolveDeps(typeof input === 'string' ? { version: input } : input)
  const cache = new RenderCache(deps.cacheSize)
  const app = new Hono()

  // Never cached: a dancer saved a moment later must not stay "not found".
  const notFound = (c: Context, message = 'no such picture') => c.json({ error: { code: 'not_found', message } }, 404, { 'Cache-Control': 'no-store' })

  async function sendImage(c: Context, view: View | undefined, what: string) {
    const sizeQ = c.req.query('size') ?? 'link'
    if (sizeQ !== 'link' && sizeQ !== 'story') return c.json({ error: { code: 'bad_request', message: 'size is link or story' } }, 400)
    if (!view) return notFound(c)
    const size: Size = sizeQ
    const hash = imageKey(view, size)
    const etag = `"${hash}"`
    const headers = { 'Cache-Control': IMAGE_CACHE_CONTROL, ETag: etag }
    if (matches(c.req.header('if-none-match'), etag)) return c.body(null, 304, headers)
    const t0 = performance.now()
    const { png, hit } = await cache.get(hash, () => renderPng(view, size))
    const ms = Math.round(performance.now() - t0)
    if (!hit) deps.log({ severity: 'INFO', message: `rendered ${what} (${size}) in ${ms} ms`, renderMs: ms, image: what, size, bytes: png.length })
    return c.body(new Uint8Array(png), 200, {
      ...headers,
      'Content-Type': 'image/png',
      'Content-Length': String(png.length),
      'Server-Timing': `render;dur=${hit ? 0 : ms};desc="${hit ? 'cache' : 'render'}"`,
    })
  }

  app.get('/healthz', (c) => c.json({ ok: true as const, service: 'og', version: deps.version }))
  app.get('/og/healthz', (c) => c.json({ ok: true as const, service: 'og', version: deps.version }))
  // /health too: Cloud Run's front end answers some paths ending in z itself, so the deploy smoke test uses this one.
  app.get('/health', (c) => c.json({ ok: true as const, service: 'og', version: deps.version }))

  app.get('/img/brand.png', (c) => sendImage(c, brandView(deps.origin), 'brand'))
  app.get('/img/:kind/:file', async (c) => {
    const kind = c.req.param('kind') as Kind
    const file = c.req.param('file')
    if (!KINDS.includes(kind) || !file.endsWith('.png')) return notFound(c)
    const id = file.slice(0, -'.png'.length)
    return sendImage(c, await viewFor(deps, kind, id, c.req.query('day')), `${kind}/${id}`)
  })
  app.all('/img/*', (c) => notFound(c))

  // ---------- pages ----------

  const genericTags = (url: string): OgTags => ({
    ...GENERIC_META, url, image: `${deps.origin}/img/brand.png?size=link&v=${imageKey(brandView(deps.origin), 'link').slice(0, 12)}`,
    imageAlt: GENERIC_META.alt,
  })

  async function page(c: Context, tags: OgTags, status: 200 | 404 = 200) {
    const shell = (await deps.shell()) ?? fallbackShell()
    return c.html(injectTags(shell, ogTags(tags)), status, { 'Cache-Control': PAGE_CACHE_CONTROL })
  }

  /** A page must always boot the app: any failure falls back to the generic tags. */
  async function safely(c: Context, build: () => Promise<{ tags: OgTags; status: 200 | 404 }>) {
    try {
      const { tags, status } = await build()
      return await page(c, tags, status)
    } catch (err) {
      const e = err as Error
      deps.log({ severity: 'ERROR', message: `og page failed: ${e.message}`, stack: e.stack, path: c.req.path })
      return page(c, genericTags(`${deps.origin}${c.req.path}`))
    }
  }

  const userPage = (c: Context) =>
    safely(c, async () => {
      const handle = c.req.param('handle') ?? ''
      const d = await deps.store.dancerByHandle(handle)
      if (!d) return { tags: genericTags(`${deps.origin}/u/${encodeURIComponent(handle.toLowerCase())}`), status: 404 }
      const view = cardView(d, await deps.store.studioShelf(d.uid), deps.origin)
      const m = profileMeta(d)
      const h = d.user.handle
      return {
        status: 200,
        tags: {
          title: m.title, description: m.description, imageAlt: m.alt, type: 'profile',
          url: profileUrl(deps.origin, h),
          image: `${deps.origin}/img/card/${h}.png?size=link&v=${imageKey(view, 'link').slice(0, 12)}`,
        },
      }
    })

  const eventPage = (c: Context) =>
    safely(c, async () => {
      const id = c.req.param('eventId') ?? ''
      const e = await deps.store.event(id)
      if (!e) return { tags: genericTags(`${deps.origin}/e/${encodeURIComponent(id)}`), status: 404 }
      const view = eventCardView(id, e, deps.origin)
      const m = eventMeta(e)
      return {
        status: 200,
        tags: {
          title: m.title, description: m.description, imageAlt: m.alt,
          url: eventUrl(deps.origin, id),
          image: `${deps.origin}/img/event/${encodeURIComponent(id)}.png?size=link&v=${imageKey(view, 'link').slice(0, 12)}`,
        },
      }
    })

  for (const prefix of ['', '/og']) {
    app.get(`${prefix}/u/:handle`, userPage)
    app.get(`${prefix}/e/:eventId`, eventPage)
  }
  // Every other path Hosting sends here is an app route (e.g. /e/code/…): serve the shell.
  for (const p of ['/u/*', '/e/*', '/og/*', '/u', '/e', '/og']) app.get(p, (c) => safely(c, async () => ({ tags: genericTags(`${deps.origin}${c.req.path}`), status: 200 })))

  app.notFound((c) => c.json({ error: { code: 'not_found', message: 'no such route' } }, 404))
  app.onError((err, c) => {
    deps.log({ severity: 'ERROR', message: err.message, stack: err.stack, path: c.req.path })
    return c.json({ error: { code: 'internal', message: 'something went wrong' } }, 500)
  })
  return Object.assign(app, { renderCache: cache })
}
