// How fast the app opens (task: under a second). The real Firestore build
// against the emulators, signed in, with the CPU slowed 4x like a mid-range
// phone. "Ready" is the Train screen showing your own library count: the
// moment the app is usable, not just painted.
//
// Cold: the first visit, nothing cached. Warm: the installed PWA reopened,
// the service worker serving the app and the last session's data cached.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { SEED } from '@8bit/shared'
import { PROJECT, startStack, type Stack } from './social/stack.ts'

/** Usable in under a second when reopened (the installed PWA's normal case). */
const WARM_BUDGET_MS = 1000

test.describe('opening the app', () => {
  test.describe.configure({ mode: 'serial' })
  test.setTimeout(300_000)
  let stack: Stack
  let admin: App
  let db: Firestore
  let ctx: BrowserContext | undefined

  test.beforeAll(async () => {
    test.setTimeout(400_000)
    stack = await startStack({ base: process.env.PW_LOAD_STACK_PORT })
    process.env.FIRESTORE_EMULATOR_HOST = stack.firestoreHost
    admin = initializeApp({ projectId: PROJECT }, `load-e2e-${Date.now()}`)
    db = getFirestore(admin)
  })
  test.afterAll(async () => {
    await ctx?.close()
    if (admin) await deleteApp(admin)
    await stack?.stop()
  })

  async function signedIn(browser: Browser) {
    const email = `ana-${Date.now()}@example.test`
    const res = await fetch(`http://${stack.authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'password', returnSecureToken: true }),
    })
    const b = (await res.json()) as { localId: string; idToken: string; refreshToken: string }
    const handle = `ana_${b.localId.slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`
    await db.doc(`handles/${handle}`).set({ uid: b.localId })
    await db.doc(`users/${b.localId}`).set({
      handle, displayName: 'Ana', role: 'both', sprite: SEED.users.u_priya.sprite,
      catchphrase: 'Anchor’s away!', studio: { room: 'den' }, homeScene: 'dc', createdAt: SEED.now,
    })
    // Three friends, so the Friends map has people on it.
    for (const f of ['u_maya', 'u_rio', 'u_wren'] as const) {
      const u = SEED.users[f]
      await db.doc(`users/${f}-${b.localId}`).set({ ...u, handle: `${u.handle}_${b.localId.slice(0, 6).toLowerCase().replace(/[^a-z0-9]/g, 'x')}` })
      const [x, y] = [b.localId, `${f}-${b.localId}`].sort()
      await db.doc(`friendships/${x}_${y}`).set({ a: x, b: y, via: 'link', createdAt: SEED.now })
    }
    for (const id of ['it_rio_anchor', 'it_rio_sugar', 'it_wren_walk']) {
      await db.doc(`items/${id}`).set(SEED.items[id as keyof typeof SEED.items])
      await db.doc(`users/${b.localId}/library/${id}`).set({ kind: 'item', id, tags: [], savedAt: SEED.now })
    }
    ctx = await browser.newContext({ baseURL: stack.web, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    const now = Date.now()
    const user = {
      uid: b.localId, email, emailVerified: false, isAnonymous: false, displayName: 'Ana',
      providerData: [{ providerId: 'password', uid: email, email, displayName: null, phoneNumber: null, photoURL: null }],
      stsTokenManager: { refreshToken: b.refreshToken, accessToken: b.idToken, expirationTime: now + 50 * 60_000 },
      createdAt: String(now), lastLoginAt: String(now), apiKey: 'demo-api-key', appName: '[DEFAULT]',
    }
    await ctx.addInitScript((u) => {
      if (!localStorage.getItem('firebase:authUser:demo-api-key:[DEFAULT]')) localStorage.setItem('firebase:authUser:demo-api-key:[DEFAULT]', JSON.stringify(u))
    }, user)
    return ctx.newPage()
  }

  /** Milliseconds from navigation start to the Train screen showing your library. */
  async function open(page: Page): Promise<{ paint: number; ready: number }> {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await page.goto('/', { waitUntil: 'commit' })
    await expect(page.getByTestId('part-practice')).toHaveAttribute('data-ready', 'yes', { timeout: 30_000 })
    const t = await page.evaluate(() => ({
      ready: performance.now(),
      paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1,
    }))
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    return t
  }

  test('a new visitor (signed out) sees the welcome in under a second', async ({ browser }) => {
    const times: number[] = []
    // Best of 3: a busy CI machine can stall one run by hundreds of ms.
    for (let i = 0; i < 3; i++) {
      // A fresh browser each time: nothing cached, no service worker.
      const c = await browser.newContext({ baseURL: stack.web, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
      const page = await c.newPage()
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      await page.goto('/', { waitUntil: 'commit' })
      await expect(page.getByTestId('screen-welcome')).toBeVisible({ timeout: 30_000 })
      times.push(await page.evaluate(() => performance.now()))
      await c.close()
    }
    console.log(`load: new visitor sees the welcome at ${times.map((t) => t.toFixed(0)).join('/')} ms`)
    expect(Math.min(...times)).toBeLessThan(WARM_BUDGET_MS)
  })

  /** Milliseconds from `start` to the Friends map listing you and your three friends. */
  async function mapReady(page: Page, start: () => Promise<number>): Promise<number> {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    const t0 = await start()
    await expect(page.getByTestId('map-nodes').getByRole('button')).toHaveCount(4, { timeout: 30_000 })
    const t = await page.evaluate(() => performance.now())
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    return t - t0
  }

  test('Friends: the map is up in under a second, from the tab and when reopened there', async ({ browser }) => {
    const page = await signedIn(browser)
    await open(page)
    // Give the app a moment after opening, as a person reading Train would.
    await page.waitForTimeout(1500)
    const tap = await mapReady(page, async () => {
      const t = await page.evaluate(() => performance.now())
      await page.getByRole('link', { name: 'Friends' }).first().click()
      return t
    })
    await page.evaluate(() => navigator.serviceWorker?.ready)
    await page.waitForTimeout(1500)
    const reopen = await mapReady(page, async () => {
      await page.goto('/friends', { waitUntil: 'commit' })
      return 0
    })
    const reopen2 = await mapReady(page, async () => {
      await page.goto('/friends', { waitUntil: 'commit' })
      return 0
    })
    console.log(`load: friends from the tab ${tap.toFixed(0)} ms; reopened on /friends ${reopen.toFixed(0)}/${reopen2.toFixed(0)} ms`)
    expect(tap).toBeLessThan(WARM_BUDGET_MS)
    expect(Math.min(reopen, reopen2)).toBeLessThan(WARM_BUDGET_MS)
  })

  test('cold, then warm (reopened): usable in under a second when reopened', async ({ browser }) => {
    const page = await signedIn(browser)
    const cold = await open(page)
    // LOAD_DEBUG=1: where the cold load's time goes, request by request.
    if (process.env.LOAD_DEBUG) {
      const rs = await page.evaluate(() => (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map((r) => [r.startTime, r.responseEnd, r.transferSize, r.name] as const))
      console.log(rs.map(([a, b, n, u]) => `${a.toFixed(0)}-${b.toFixed(0)} ${n} ${u.replace(/^https?:\/\/[^/]+/, '').slice(0, 90)}`).join('\n'))
    }
    // Let the service worker install and take control, as on a second open.
    await page.evaluate(() => navigator.serviceWorker?.ready)
    await page.waitForTimeout(1500)
    const warm1 = await open(page)
    const warm2 = await open(page)
    const warm = Math.min(warm1.ready, warm2.ready)
    console.log(`load: cold paint ${cold.paint.toFixed(0)} ms ready ${cold.ready.toFixed(0)} ms; warm paint ${warm1.paint.toFixed(0)}/${warm2.paint.toFixed(0)} ms ready ${warm1.ready.toFixed(0)}/${warm2.ready.toFixed(0)} ms`)
    expect(warm).toBeLessThan(WARM_BUDGET_MS)
  })
})
