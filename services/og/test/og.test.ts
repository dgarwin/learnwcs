// The og service on the in-memory SEED world: pages, pictures, caching.
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { HealthRes, SEED } from '@8bit/shared'
import { createApp, IMAGE_CACHE_CONTROL, localToday } from '../src/app.ts'
import { renderPng } from '../src/render/render.ts'
import { memoryStore, type Store } from '../src/store.ts'
import { boardView, cardView, meView } from '../src/views.ts'
import { HOSTILE, meta, pngSize, seedWith, SHELL } from './helpers.ts'

const ORIGIN = 'https://trainwcs.com'
const make = (store: Store = memoryStore(), shell: () => Promise<string | undefined> = async () => SHELL) =>
  createApp({ store, shell, origin: ORIGIN, log: () => {}, version: 'test' })
const app = make()

const png = async (res: Response) => Buffer.from(await res.arrayBuffer())

describe('healthz', () => {
  for (const path of ['/healthz', '/og/healthz', '/health']) {
    it(`${path} is 200 with the shared health shape`, async () => {
      const res = await app.request(path)
      expect(res.status).toBe(200)
      expect(HealthRes.parse(await res.json())).toEqual({ ok: true, service: 'og', version: 'test' })
    })
  }
  it('unknown routes are 404', async () => {
    expect((await app.request('/nope')).status).toBe(404)
  })
})

describe('link preview pages', () => {
  for (const path of ['/og/u/maya', '/u/maya', '/u/MAYA']) {
    it(`${path} has the Open Graph and Twitter tags, inside the app shell`, async () => {
      const res = await app.request(path)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toContain('text/html')
      const html = await res.text()
      expect(meta(html, 'og:title')).toBe('Maya (@maya) on WCS Trainer')
      expect(meta(html, 'og:description')).toBe('“Stretch it out!” Maya follows in DC. Add Maya to your world and make your own pixel dancer.')
      expect(meta(html, 'og:url')).toBe('https://trainwcs.com/u/maya')
      expect(meta(html, 'og:type')).toBe('profile')
      expect(meta(html, 'og:image')).toMatch(/^https:\/\/trainwcs\.com\/img\/card\/maya\.png\?size=link&v=[\w-]{12}$/)
      expect(meta(html, 'og:image:width')).toBe('1200')
      expect(meta(html, 'og:image:height')).toBe('630')
      expect(meta(html, 'twitter:card')).toBe('summary_large_image')
      expect(meta(html, 'twitter:image')).toBe(meta(html, 'og:image'))
      // The app still boots: its root and entry script are there, and there is one title (ours).
      expect(html).toContain('<div id="root"></div>')
      expect(html).toContain('src="/src/main.tsx"')
      expect(html.match(/<title>/g)).toHaveLength(1)
      expect(html.match(/name="description"/g)).toHaveLength(1)
      // The tags come early, right after <meta charset>.
      expect(html.indexOf('og:title')).toBeLessThan(html.indexOf('rel="icon"'))
    })
  }

  it("og:image points at a PNG this service serves, 1200×630", async () => {
    const html = await (await app.request('/u/maya')).text()
    const url = new URL(meta(html, 'og:image')!)
    const res = await app.request(url.pathname + url.search)
    expect(res.status).toBe(200)
    expect(pngSize(await png(res))).toEqual({ width: 1200, height: 630 })
  })

  it('coaches get their own card', async () => {
    const html = await (await app.request('/u/coach_rio')).text()
    expect(meta(html, 'og:title')).toBe('Coach Rio (@coach_rio) on WCS Trainer')
    expect(meta(html, 'og:description')).toContain('leads in DC')
  })

  it('escapes every value: a hostile display name and catchphrase stay text', async () => {
    const evil = make(memoryStore(seedWith((s) => {
      s.users.u_maya.displayName = HOSTILE
      s.users.u_maya.catchphrase = `</title><img src=x onerror=alert(1)>`
    })))
    const res = await evil.request('/u/maya')
    const html = await res.text()
    expect(html).not.toContain('<script>alert')
    expect(html).not.toContain('<img src=x')
    expect(html).not.toContain('"><script')
    expect(html).toContain('&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;&amp;amp;')
    expect(meta(html, 'og:title')).toBe(`${HOSTILE} (@maya) on WCS Trainer`)
    expect(meta(html, 'og:description')).toContain('</title><img src=x onerror=alert(1)>')
    expect(html.match(/<title>/g)).toHaveLength(1)
    // And the picture still draws.
    const img = await evil.request('/img/card/maya.png')
    expect(img.status).toBe(200)
    expect(pngSize(await png(img))).toEqual({ width: 1200, height: 630 })
  })

  it('an unknown handle is 404 with generic tags, and still boots the app', async () => {
    for (const path of ['/u/nobody_here', '/og/u/nobody_here', '/u/NOT A HANDLE']) {
      const res = await app.request(path)
      expect(res.status, path).toBe(404)
      const html = await res.text()
      expect(meta(html, 'og:title')).toBe('WCS Trainer')
      expect(meta(html, 'og:image')).toMatch(/^https:\/\/trainwcs\.com\/img\/brand\.png\?size=link&v=/)
      expect(meta(html, 'twitter:card')).toBe('summary_large_image')
      expect(html).toContain('<div id="root"></div>')
    }
    const brand = await app.request('/img/brand.png')
    expect(pngSize(await png(brand))).toEqual({ width: 1200, height: 630 })
  })

  it('/e/:eventId has the event tags; an unknown event is 404', async () => {
    for (const path of ['/e/ev_bop', '/og/e/ev_bop']) {
      const html = await (await app.request(path)).text()
      expect(meta(html, 'og:title')).toBe('Bop Night on WCS Trainer')
      expect(meta(html, 'og:description')).toBe("Thursdays 20:00–23:30 at Community hall, Bethesda. Add it to your world on WCS Trainer and see who's dancing.")
      expect(meta(html, 'og:url')).toBe('https://trainwcs.com/e/ev_bop')
      const img = new URL(meta(html, 'og:image')!)
      expect(img.pathname).toBe('/img/event/ev_bop.png')
      expect(pngSize(await png(await app.request(img.pathname + img.search)))).toEqual({ width: 1200, height: 630 })
    }
    expect((await app.request('/e/ev_nope')).status).toBe(404)
  })

  it('serves the app shell for any other app route under /u and /e (e.g. /e/code/…)', async () => {
    for (const path of ['/e/code/BOPNIGHT', '/u/maya/extra', '/og/anything', '/e']) {
      const res = await app.request(path)
      expect(res.status, path).toBe(200)
      const html = await res.text()
      expect(html).toContain('<div id="root"></div>')
      expect(meta(html, 'og:title')).toBe('WCS Trainer')
    }
  })

  it('pages are cached only briefly (the shell names assets a deploy replaces)', async () => {
    const res = await app.request('/u/maya')
    expect(res.headers.get('cache-control')).toBe('public, max-age=0, s-maxage=300')
  })

  it('without a shell it still sends the tags and a way into the app', async () => {
    const res = await make(memoryStore(), async () => undefined).request('/u/maya')
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(meta(html, 'og:title')).toBe('Maya (@maya) on WCS Trainer')
    expect(html).toContain('href="/"')
  })

  it('if the store fails, the page still boots the app with generic tags', async () => {
    const broken: Store = { ...memoryStore(), dancerByHandle: async () => { throw new Error('firestore is down') } }
    const logs: unknown[] = []
    const res = await createApp({ store: broken, shell: async () => SHELL, origin: ORIGIN, log: (e) => logs.push(e) }).request('/u/maya')
    expect(res.status).toBe(200)
    expect(meta(await res.text(), 'og:title')).toBe('WCS Trainer')
    expect(logs).toMatchObject([{ severity: 'ERROR' }])
  })
})

describe('share pictures', () => {
  const cases: [string, string][] = [
    ['card', '/img/card/maya.png'],
    ['card (coach)', '/img/card/coach_rio.png'],
    ['studio', '/img/studio/maya.png'],
    ['board global', '/img/board/global.png'],
    ['board scene:dc', `/img/board/${encodeURIComponent('scene:dc')}.png`],
    ['board friends', '/img/board/friends-sbdemo00000000000000000000000000me.png'],
    ['board local', '/img/board/local-sbdemo00000000000000000000000000me.png'],
    ['event', '/img/event/ev_bop.png'],
  ]
  for (const [name, path] of cases) {
    it(`${name}: a PNG at 1200×630 (link, the default) and 1080×1920 (story)`, async () => {
      for (const [q, size] of [['', { width: 1200, height: 630 }], ['?size=link', { width: 1200, height: 630 }], ['?size=story', { width: 1080, height: 1920 }]] as const) {
        const res = await app.request(path + q)
        expect(res.status, path + q).toBe(200)
        expect(res.headers.get('content-type')).toBe('image/png')
        expect(res.headers.get('cache-control')).toBe(IMAGE_CACHE_CONTROL)
        expect(res.headers.get('etag')).toMatch(/^"[\w-]{27}"$/)
        expect(pngSize(await png(res))).toEqual(size)
      }
    })
  }

  it('pictures are re-checked every time (cheap with the ETag), so a new look shows at once', () => {
    expect(IMAGE_CACHE_CONTROL).toBe('public, no-cache')
  })

  it('If-None-Match with the ETag gives 304 and no body, without rendering', async () => {
    const a = make()
    const first = await a.request('/img/card/maya.png?size=story')
    const etag = first.headers.get('etag')!
    const renders = a.renderCache.renders
    for (const inm of [etag, `W/${etag}`, `"other", ${etag}`, '*']) {
      const res = await a.request('/img/card/maya.png?size=story', { headers: { 'If-None-Match': inm } })
      expect(res.status, inm).toBe(304)
      expect(res.headers.get('etag')).toBe(etag)
      expect(res.headers.get('cache-control')).toBe(IMAGE_CACHE_CONTROL)
      expect((await res.arrayBuffer()).byteLength).toBe(0)
    }
    expect(a.renderCache.renders).toBe(renders)
    expect((await a.request('/img/card/maya.png?size=story', { headers: { 'If-None-Match': '"stale"' } })).status).toBe(200)
  })

  it('the ETag is a hash of the input data: same data, same tag; new data, new tag', async () => {
    const tag = async (a: ReturnType<typeof make>, p: string) => (await a.request(p)).headers.get('etag')
    const t1 = await tag(make(), '/img/card/maya.png')
    expect(await tag(make(), '/img/card/maya.png')).toBe(t1)
    expect(await tag(make(), '/img/card/maya.png?size=story')).not.toBe(t1)
    const changed = make(memoryStore(seedWith((s) => (s.users.u_maya.catchphrase = 'One more song!'))))
    expect(await tag(changed, '/img/card/maya.png')).not.toBe(t1)
    // og:image carries the hash too, so link unfurlers and the CDN see a new URL when the card changes.
    const v1 = meta(await (await make().request('/u/maya')).text(), 'og:image')
    const v2 = meta(await (await changed.request('/u/maya')).text(), 'og:image')
    expect(v1).not.toBe(v2)
  })

  it('renders once per content hash (in-memory LRU), and concurrent requests share one render', async () => {
    const a = make()
    const results = await Promise.all(Array.from({ length: 5 }, () => a.request('/img/studio/maya.png')))
    expect(results.every((r) => r.status === 200)).toBe(true)
    expect(a.renderCache.renders).toBe(1)
    const again = await a.request('/img/studio/maya.png')
    expect(again.headers.get('server-timing')).toContain('cache')
    expect(a.renderCache.renders).toBe(1)
  })

  it('unknown people, studios, boards, events and kinds are 404 (never cached); a bad size is 400', async () => {
    for (const p of [
      '/img/card/nobody_here.png', '/img/card/maya.jpg', '/img/studio/nobody_here.png',
      '/img/board/friends-sbnotarealshareid.png', '/img/board/moves.png', '/img/event/ev_nope.png', '/img/selfie/maya.png',
    ]) {
      const res = await app.request(p)
      expect(res.status, p).toBe(404)
      expect(res.headers.get('cache-control'), p).toBe('no-store')
      expect(await res.json()).toMatchObject({ error: { code: 'not_found' } })
    }
    expect((await app.request('/img/card')).status).toBe(404)
    expect((await app.request('/img/card/maya.png?size=huge')).status).toBe(400)
  })

  it("the card's QR code decodes to the dancer's /u/ link, in both sizes", async () => {
    for (const size of ['link', 'story']) {
      const img = PNG.sync.read(await png(await app.request(`/img/card/maya.png?size=${size}`)))
      const code = jsQR(new Uint8ClampedArray(img.data), img.width, img.height)
      expect(code?.data, size).toBe('https://trainwcs.com/u/maya')
    }
  })

  it('a warm card renders in well under 500 ms', async () => {
    const d = (await memoryStore().dancerByHandle('maya'))!
    const view = cardView(d, await memoryStore().studioShelf(d.uid), ORIGIN)
    await renderPng(view, 'link') // warm up fonts and code paths
    const times: number[] = []
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now()
      await renderPng({ ...view, bubble: `Warm ${i}` }, 'link')
      times.push(performance.now() - t0)
    }
    const median = times.sort((a, b) => a - b)[2]
    console.log(`og: warm card render (1200×630) median ${median.toFixed(0)} ms over 5 (${times.map((t) => t.toFixed(0)).join(', ')})`)
    expect(median).toBeLessThan(500)
  })
})

describe('board data', () => {
  it('the Local board by share id: the people near you, never addressed by uid', async () => {
    const b = (await memoryStore().board('local-sbdemo00000000000000000000000000me'))!
    expect(b.owner?.user.handle).toBe('dani')
    expect(b.rows.map((r) => r.uid)).toContain('u_jun')
    expect(b.rows.map((r) => r.uid)).not.toContain('u_omar')
    expect(await memoryStore().board('local-u_me')).toBeUndefined()
  })

  it('the friends board is you and your friends, ordered by days, top 10', async () => {
    expect(await memoryStore().board('friends-u_me')).toBeUndefined() // WS-LAUNCH: never by uid
    const b = (await memoryStore().board('friends-sbdemo00000000000000000000000000me'))!
    expect(b.rows.map((r) => r.uid).sort()).toEqual(['u_jun', 'u_lena', 'u_maya', 'u_me', 'u_priya', 'u_rio', 'u_theo', 'u_wren'])
    const v = boardView(b, ORIGIN)
    expect(v.rows.map((r) => r.days)).toEqual([...v.rows.map((r) => r.days)].sort((x, y) => y - x))
    expect(v.headline).toMatch(/^Our crew practiced \d+ days in the last 4 weeks$/)
    expect(v.url).toBe('https://trainwcs.com/u/dani')
  })
  it('the DC board has only DC dancers; boards talk about days, never moves', async () => {
    const v = boardView((await memoryStore().board('scene:dc'))!, ORIGIN)
    expect(v.rows.map((r) => r.name)).not.toContain('Omar')
    expect(v.rows.length).toBeLessThanOrEqual(10)
    // The words (each dancer's move is only how they are drawn).
    expect(JSON.stringify({ ...v, rows: v.rows.map(({ move: _m, ...r }) => r) })).not.toMatch(/move/i)
    expect(v.headline).toMatch(/^The DC scene practiced \d+ days/)
  })
  it('only people who trained are ranked; the rest are warming up, never on the podium', async () => {
    const zero = { days28: 0, minutes28: 0 }
    const base = (await memoryStore().board('friends-sbdemo00000000000000000000000000me'))!
    const b = { ...base, rows: base.rows.map((r, i) => (i >= 2 ? { ...r, ...zero } : r)) }
    const v = boardView(b, ORIGIN)
    expect(v.rows.map((r) => r.name)).toEqual(base.rows.slice(0, 2).map((r) => r.displayName))
    expect(v.rows.every((r) => r.days > 0)).toBe(true)
    expect(v.warming).toEqual(base.rows.slice(2).map((r) => r.displayName))
  })
  it('podium dancers carry their own move, so the picture draws it', async () => {
    const store = memoryStore(seedWith((s) => {
      s.users.u_maya.move = 'twerk'
      s.users.u_rio.move = 'carlton'
    }))
    const v = boardView((await store.board('friends-sbdemo00000000000000000000000000me'))!, ORIGIN)
    const moveOf = (name: string) => (Object.values(SEED.users) as { displayName: string }[]).find((u) => u.displayName === name)
    expect(v.rows.find((r) => moveOf(r.name) === SEED.users.u_maya)?.move).toBe('twerk')
    expect(v.rows.find((r) => moveOf(r.name) === SEED.users.u_rio)?.move).toBe('carlton')
    // And the picture draws with them.
    const res = await make(store).request('/img/board/friends-sbdemo00000000000000000000000000me.png?size=story')
    expect(res.status).toBe(200)
  })
  it('an empty board still draws, cozily', async () => {
    const empty = make(memoryStore(seedWith((s) => (s.leaderboards.global.rows = []))))
    const res = await empty.request('/img/board/global.png?size=story')
    expect(pngSize(await png(res))).toEqual({ width: 1080, height: 1920 })
  })
  it('a scene or global board the ranks job has not written yet draws empty, not 404', async () => {
    const none = make(memoryStore(seedWith((s) => delete (s.leaderboards as Record<string, unknown>).global)))
    const res = await none.request('/img/board/global.png?size=story')
    expect(res.status).toBe(200)
    expect(pngSize(await png(res))).toEqual({ width: 1080, height: 1920 })
    expect((await none.request('/img/board/scene:nowhere.png')).status).toBe(200)
  })
})

describe('me picture', () => {
  const ME = 'sbdemo00000000000000000000000000me'
  const day = (d: string) => ({ seconds: Number(d), rawSeconds: Number(d) })

  it('is your month and week, by the board share id, never by uid', async () => {
    const owner = (await memoryStore().dancer('u_me'))!
    const v = meView({ owner, days: { '2026-11-30': day('600'), '2026-12-01': day('61'), '2026-12-14': day('120'), '2026-12-15': day('300') }, drills: { '2026-11-30': 4, '2026-12-01': 2, '2026-12-14': 1, '2026-12-15': 3 } }, '2026-12-15', ORIGIN)
    // Mon 14 Dec starts the week: 1 + 3 drills. December: 3 days, 6 drills. Minutes don't show.
    expect(v).toMatchObject({ kicker: 'WCS TRAINER · DECEMBER', headline: 'I practiced 3 days this month', name: 'Dani', url: 'https://trainwcs.com/u/dani' })
    expect(v.stats).toEqual([[3, 'days this month'], [6, 'drills this month'], [4, 'drills this week']])
    expect(v.sprite).toEqual(owner.user.sprite)
    expect(await memoryStore().practice('u_me', '2026-01-01')).toBeUndefined()
    expect((await app.request('/img/me/u_me.png')).status).toBe(404)
  })

  it('draws in both sizes, with a QR code to your /u/ link', async () => {
    for (const size of ['link', 'story'] as const) {
      const res = await app.request(`/img/me/${ME}.png?size=${size}`)
      expect(res.status).toBe(200)
      expect(res.headers.get('cache-control')).toBe(IMAGE_CACHE_CONTROL)
      const img = PNG.sync.read(await png(res))
      expect({ width: img.width, height: img.height }).toEqual(size === 'link' ? { width: 1200, height: 630 } : { width: 1080, height: 1920 })
      expect(jsQR(new Uint8ClampedArray(img.data), img.width, img.height)?.data, size).toBe('https://trainwcs.com/u/dani')
    }
  })

  it("uses the app's local day, within a day of the server's", () => {
    const now = new Date('2026-12-18T03:00:00Z')
    expect(localToday('2026-12-17', now)).toBe('2026-12-17')
    expect(localToday('2026-12-19', now)).toBe('2026-12-19')
    expect(localToday('2026-11-01', now)).toBe('2026-12-18')
    expect(localToday('nope', now)).toBe('2026-12-18')
    expect(localToday(undefined, now)).toBe('2026-12-18')
  })
})

describe('your move in the pictures', () => {
  it("card, studio and Me pictures carry the dancer's move, so a twerker is drawn twerking", async () => {
    const store = memoryStore(seedWith((s) => { s.users.u_me.move = 'twerk' }))
    const owner = (await store.dancer('u_me'))!
    expect(cardView(owner, [], ORIGIN).move).toBe('twerk')
    expect(meView({ owner, days: {}, drills: {} }, '2026-12-15', ORIGIN).move).toBe('twerk')
    // The move changes the picture (and its ETag).
    const tag = async (st: Store, path: string) => (await make(st).request(path)).headers.get('etag')
    for (const path of ['/img/card/dani.png', '/img/studio/dani.png']) {
      expect(await tag(store, path), path).not.toBe(await tag(memoryStore(seedWith((s) => { s.users.u_me.move = 'floss' })), path))
    }
  })
})
