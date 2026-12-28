// The og service against the Firestore emulator with the SEED world loaded
// (npm run test:emulator runs the seed first). Requests go over real HTTP,
// the way curl or a link unfurler would make them.
import { serve, type ServerType } from '@hono/node-server'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SEED } from '@8bit/shared'
import { createApp } from '../src/app.ts'
import { firestoreStore } from '../src/store.ts'
import { HOSTILE, meta, pngSize, SHELL } from './helpers.ts'

const hasEmulator = !!process.env.FIRESTORE_EMULATOR_HOST
const projectId = process.env.GCLOUD_PROJECT ?? 'demo-8bitwcs'

describe.skipIf(!hasEmulator)('og service (emulator, over HTTP)', () => {
  let admin: App
  let db: Firestore
  let server: ServerType
  let base = ''
  const logs: { message: string; renderMs?: number }[] = []
  const hostile = `evil_${Date.now().toString(36).slice(-8)}`

  beforeAll(async () => {
    admin = initializeApp({ projectId }, `og-test-${Date.now()}`)
    db = getFirestore(admin)
    // A dancer with a hostile name and catchphrase, next to the seed world.
    await db.doc(`handles/${hostile}`).set({ uid: `u_${hostile}` })
    await db.doc(`users/u_${hostile}`).set({ ...SEED.users.u_maya, handle: hostile, displayName: HOSTILE, catchphrase: '"><img src=x onerror=alert(1)>' })
    // WS-LAUNCH: the friends board is addressed by an opaque share id (the api makes these).
    await db.doc('shareIds/sbdemo00000000000000000000000000me').set({ uid: 'u_me', kind: 'board', createdAt: SEED.now })
    const app = createApp({ store: firestoreStore(db), shell: async () => SHELL, origin: 'https://trainwcs.com', log: (e) => logs.push(e) })
    await new Promise<void>((resolve) => {
      server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }, (info) => {
        base = `http://127.0.0.1:${info.port}`
        resolve()
      })
    })
  })
  afterAll(async () => {
    await new Promise((r) => server?.close(r))
    await deleteApp(admin)
  })

  const get = (path: string, headers: Record<string, string> = {}) => fetch(base + path, { headers })

  it('GET /og/u/maya and /u/maya have og:title, og:image and og:description', async () => {
    for (const path of ['/og/u/maya', '/u/maya']) {
      const res = await get(path, { 'user-agent': 'facebookexternalhit/1.1' })
      expect(res.status).toBe(200)
      const html = await res.text()
      expect(meta(html, 'og:title')).toBe('Maya (@maya) on WCS Trainer')
      expect(meta(html, 'og:description')).toContain('Stretch it out!')
      expect(meta(html, 'og:image')).toMatch(/^https:\/\/trainwcs\.com\/img\/card\/maya\.png\?size=link&v=/)
      expect(meta(html, 'twitter:card')).toBe('summary_large_image')
      expect(html).toContain('<div id="root"></div>')
    }
  })

  it('GET /u/coach_rio is the coach', async () => {
    const html = await (await get('/u/coach_rio')).text()
    expect(meta(html, 'og:title')).toBe('Coach Rio (@coach_rio) on WCS Trainer')
  })

  it('pictures are valid PNGs at 1200×630 and 1080×1920', async () => {
    const paths = ['/img/card/maya.png', '/img/card/coach_rio.png', '/img/studio/maya.png', '/img/board/global.png', '/img/board/scene%3Adc.png', '/img/board/friends-sbdemo00000000000000000000000000me.png', '/img/event/ev_bop.png']
    for (const p of paths) {
      for (const [size, dims] of [['link', { width: 1200, height: 630 }], ['story', { width: 1080, height: 1920 }]] as const) {
        const res = await get(`${p}?size=${size}`)
        expect(res.status, p).toBe(200)
        expect(pngSize(Buffer.from(await res.arrayBuffer()))).toEqual(dims)
      }
    }
  })

  it('304 on a matching ETag', async () => {
    const first = await get('/img/card/maya.png?size=story')
    const etag = first.headers.get('etag')!
    expect(first.headers.get('cache-control')).toBe('public, no-cache')
    const res = await get('/img/card/maya.png?size=story', { 'if-none-match': etag })
    expect(res.status).toBe(304)
  })

  it('the friends board is computed from friendships and stats', async () => {
    const b = (await firestoreStore(db).board('friends-sbdemo00000000000000000000000000me'))!
    expect(b.rows.map((r) => r.uid).sort()).toEqual(['u_jun', 'u_lena', 'u_maya', 'u_me', 'u_priya', 'u_rio', 'u_theo', 'u_wren'])
    expect(b.rows[0].days28).toBeGreaterThanOrEqual(b.rows.at(-1)!.days28)
  })

  it('WS-LAUNCH: a friends board is not reachable by uid, and studios are not reachable by uid', async () => {
    for (const p of ['/img/board/friends-u_me.png', '/img/board/friends-u_maya.png', '/img/studio/u_maya.png', '/img/studio/u_me.png']) {
      expect((await get(p)).status, p).toBe(404)
    }
    // A share id of another kind does not open a board.
    await db.doc('shareIds/sbwrongkind').set({ uid: 'u_me', kind: 'studio', createdAt: SEED.now })
    expect((await get('/img/board/friends-sbwrongkind.png')).status).toBe(404)
  })

  it('the Me picture reads your days by the board share id; never by uid or another kind of id', async () => {
    await db.doc('users/u_me/days/2031-03-02').set({ seconds: 600, rawSeconds: 600 })
    await db.doc('users/u_me/days/2031-03-03').set({ seconds: 60, rawSeconds: 60 })
    await db.doc('users/u_me/days/2031-01-01').set({ seconds: 900, rawSeconds: 900 })
    const p = (await firestoreStore(db).practice('sbdemo00000000000000000000000000me', '2031-02-01'))!
    expect(p.owner.uid).toBe('u_me')
    expect(p.days['2031-03-02']).toEqual({ seconds: 600, rawSeconds: 600 })
    expect(p.days['2031-01-01']).toBeUndefined()
    expect((await get('/img/me/sbdemo00000000000000000000000000me.png?size=story')).status).toBe(200)
    for (const id of ['u_me', 'sbwrongkind', 'sbnotarealshareid']) expect((await get(`/img/me/${id}.png`)).status, id).toBe(404)
  })

  it('escapes a hostile display name', async () => {
    const html = await (await get(`/u/${hostile}`)).text()
    expect(html).not.toContain('<script>alert')
    expect(html).not.toContain('<img src=x')
    expect(meta(html, 'og:title')).toBe(`${HOSTILE} (@${hostile}) on WCS Trainer`)
    expect((await get(`/img/card/${hostile}.png`)).status).toBe(200)
  })

  it('404s for unknown handles, studios, boards and events', async () => {
    const page = await get('/u/nobody_at_all')
    expect(page.status).toBe(404)
    expect(meta(await page.text(), 'og:title')).toBe('WCS Trainer')
    for (const p of ['/img/card/nobody_at_all.png', '/img/studio/nobody_here.png', '/img/board/nope.png', '/img/board/friends-sbnotarealshareid.png', '/img/event/ev_nope.png']) {
      const r = await get(p)
      expect(r.status, p).toBe(404)
      // Never cached: the dancer or board may exist a minute from now.
      expect(r.headers.get('cache-control'), p).toBe('no-store')
    }
    // A scene whose board the ranks job hasn't computed yet is an empty board, not a 404.
    expect((await get('/img/board/scene%3Anowhere.png')).status).toBe(200)
    expect((await get('/e/ev_nope')).status).toBe(404)
  })

  it('a warm card renders in under 500 ms (logged)', async () => {
    await get('/img/card/coach_wren.png') // warm
    const t0 = performance.now()
    const res = await get('/img/card/coach_wren.png?size=story')
    const ms = performance.now() - t0
    expect(res.status).toBe(200)
    const rendered = logs.find((l) => l.message.startsWith('rendered card/coach_wren (story)'))
    console.log(`og (emulator): warm story card request ${ms.toFixed(0)} ms, render ${rendered?.renderMs} ms`)
    expect(rendered?.renderMs).toBeLessThan(500)
  })
})
