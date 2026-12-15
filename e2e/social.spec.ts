// WS-SOCIAL: Find others (S12), the event page and EventAdded (S14).
//
// 1. Against the fake client (the default preview): axe, tap targets, console
//    errors, and that the location is asked for only on the explicit tap.
// 2. Two phones against the real api and the emulators (e2e/social/stack.ts):
//    two contexts at the same mocked location see each other only while both
//    share; turning it off, or the clock passing 3 h, removes them; check-ins
//    follow the geofence and hours; a second poke the same day is 429; and
//    nothing in Firestore holds a coordinate. Screenshots of S12, S14 and the
//    event page go to docs/screens/social/.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { SEED, friendshipId } from '@8bit/shared'
import { allDocs, coordinateFields } from '../services/api/test/scan.ts'
import { PROJECT, ROOT, startStack, type Stack } from './social/stack.ts'
import { isEmulatorStreamNoise } from './emulator-noise.ts'

const SHOTS = join(ROOT, 'docs/screens/social')
mkdirSync(SHOTS, { recursive: true })

const BOP = SEED.events.ev_bop
const VENUE = { latitude: BOP.geo.lat, longitude: BOP.geo.lng }
const THU_9PM = '2026-12-18T02:00:00.000Z' // Bop Night, 21:00 in New York

/** Firebase Auth preloads Google's sign-in helper from apis.google.com, which this test machine can't reach. */
const OFFLINE_HOSTS = /^https:\/\/apis\.google\.com\//

function watchErrors(page: Page, allow: RegExp[] = []) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() !== 'error' || allow.some((r) => r.test(m.text())) || OFFLINE_HOSTS.test(m.location().url) || isEmulatorStreamNoise(m)) return
    errors.push(`console: ${m.text()} (${m.location().url})`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

async function seriousAxe(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"], [role="switch"], [role="tab"]')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && (r.width < 43.5 || r.height < 43.5)
      })
      .map((el) => `${el.tagName} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`))
}

/** Counts calls to the Geolocation API, so a test can prove it is used only on a tap. */
const COUNT_GEO = () => {
  const w = window as unknown as { __geoCalls: number }
  w.__geoCalls = 0
  const g = navigator.geolocation
  const orig = g.getCurrentPosition.bind(g)
  g.getCurrentPosition = (...a: Parameters<Geolocation['getCurrentPosition']>) => {
    w.__geoCalls++
    return orig(...a)
  }
  const watch = g.watchPosition.bind(g)
  g.watchPosition = (...a: Parameters<Geolocation['watchPosition']>) => {
    w.__geoCalls += 100
    return watch(...a)
  }
}
const geoCalls = (page: Page) => page.evaluate(() => (window as unknown as { __geoCalls: number }).__geoCalls)

// ---------------------------------------------------------------- fake data

test.describe('social screens on the fake client', () => {
  test.beforeEach(async ({ context }) => {
    // The fake's clock is the seed's: keep the page's in step with it.
    await context.clock.setFixedTime(new Date(SEED.now))
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation(VENUE)
    await context.addInitScript(COUNT_GEO)
  })

  for (const path of ['/find', '/find?tab=tonight', '/find?tab=new', '/e/ev_bop', '/e/code/BOPNIGHT']) {
    test(`axe, tap targets and console on ${path}`, async ({ page }) => {
      const errors = watchErrors(page)
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expect(page.getByText('Loading…')).toHaveCount(0)
      await expect(page.getByText('Adding the event…')).toHaveCount(0)
      expect(await seriousAxe(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
      expect(await geoCalls(page)).toBe(0)
      expect(errors).toEqual([])
    })
  }

  test('nearby asks for the location only on the tap, says what it keeps, and lists people', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/find')
    const sw = page.getByRole('switch', { name: 'Share my studio nearby' })
    await expect(sw).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByTestId('share-card')).toContainText('about 1 km wide')
    await expect(page.getByTestId('share-card')).toContainText('3 hours')
    await page.getByRole('tab', { name: 'Tonight' }).click()
    await page.getByRole('tab', { name: 'Nearby' }).click()
    expect(await geoCalls(page)).toBe(0)
    await sw.click()
    await expect(sw).toHaveAttribute('aria-checked', 'true')
    expect(await geoCalls(page)).toBe(1)
    await expect(page.getByTestId('nearby-countdown')).toContainText('3 h')
    await expect(page.getByTestId('nearby-priya')).toBeVisible()
    await expect(page.getByTestId('nearby-sam')).toBeVisible()
    await expect(page.getByTestId('nearby-priya').getByRole('button', { name: 'Poke Priya' })).toBeVisible()
    await page.getByRole('button', { name: 'Add Sam' }).click()
    await expect(page.getByTestId('nearby-sam').getByRole('button', { name: 'Poke Sam' })).toBeVisible()
    expect(await seriousAxe(page)).toEqual([])
    await sw.click()
    await expect(sw).toHaveAttribute('aria-checked', 'false')
    expect(await geoCalls(page)).toBe(1)
    expect(errors).toEqual([])
  })

  test('on an off night the event refuses "I\'m here" kindly and takes "Dancing from home"', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/e/ev_bop')
    await page.getByRole('button', { name: 'I’m here: check in' }).click()
    await expect(page.getByTestId('checkin-status-ev_bop')).toHaveText('Bop Night is not on right now')
    await page.getByRole('button', { name: 'Dancing from home' }).click()
    await expect(page.getByTestId('checkin-status-ev_bop')).toHaveText('You’re dancing from home tonight.')
    expect(errors).toEqual([])
  })
})

// ------------------------------------------------- two phones, api, emulators

interface Dancer {
  uid: string
  handle: string
  name: string
  email: string
  idToken: string
  refreshToken: string
}

test.describe('two phones against the api and the emulators', () => {
  test.describe.configure({ mode: 'serial' })
  test.setTimeout(120_000)

  let stack: Stack
  let admin: App
  let db: Firestore
  let ana: Dancer, ben: Dancer, maya: Dancer
  let ctxA: BrowserContext, ctxB: BrowserContext
  let pageA: Page, pageB: Page
  let errorsA: string[], errorsB: string[]

  async function signUp(name: string): Promise<Dancer> {
    const email = `${name.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`
    const res = await fetch(`http://${stack.authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'password', returnSecureToken: true }),
    })
    const b = (await res.json()) as { localId: string; idToken: string; refreshToken: string }
    const handle = `${name.toLowerCase()}_${b.localId.slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`
    await db.doc(`handles/${handle}`).set({ uid: b.localId })
    const look = name === 'Ana' ? SEED.users.u_priya.sprite : name === 'Ben' ? SEED.users.u_jun.sprite : SEED.users.u_maya.sprite
    await db.doc(`users/${b.localId}`).set({
      handle, displayName: name, role: 'both', sprite: look,
      catchphrase: name === 'Ana' ? 'Anchor’s away!' : name === 'Ben' ? 'Who’s DJing tonight?' : 'Stretch it out!',
      studio: { room: 'den' }, homeScene: 'dc', createdAt: SEED.now,
    })
    return { uid: b.localId, handle, name, email, idToken: b.idToken, refreshToken: b.refreshToken }
  }

  /** A phone signed in as `d`: the Firebase Auth user is put where the SDK looks for it on start. */
  async function phone(browser: Browser, d: Dancer) {
    const ctx = await browser.newContext({
      baseURL: stack.web, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      geolocation: VENUE, permissions: ['geolocation'], serviceWorkers: 'block',
    })
    await ctx.clock.setFixedTime(new Date(THU_9PM))
    const user = {
      uid: d.uid, email: d.email, emailVerified: false, isAnonymous: false, displayName: d.name,
      providerData: [{ providerId: 'password', uid: d.email, email: d.email, displayName: null, phoneNumber: null, photoURL: null }],
      stsTokenManager: { refreshToken: d.refreshToken, accessToken: d.idToken, expirationTime: Date.parse(THU_9PM) + 50 * 60_000 },
      createdAt: String(Date.now()), lastLoginAt: String(Date.now()), apiKey: 'demo-api-key', appName: '[DEFAULT]',
    }
    await ctx.addInitScript((u) => {
      localStorage.setItem('firebase:authUser:demo-api-key:[DEFAULT]', JSON.stringify(u))
    }, user)
    await ctx.addInitScript(COUNT_GEO)
    const page = await ctx.newPage()
    return { ctx, page }
  }

  async function setClock(iso: string) {
    await fetch(`${stack.web}/__clock`, { method: 'POST', body: JSON.stringify({ iso }) })
    await ctxA.clock.setFixedTime(new Date(iso))
    await ctxB.clock.setFixedTime(new Date(iso))
  }

  const friends = (x: Dancer, y: Dancer) => db.doc(`friendships/${friendshipId(x.uid, y.uid)}`).set({
    a: x.uid < y.uid ? x.uid : y.uid, b: x.uid < y.uid ? y.uid : x.uid, via: 'qr', createdAt: SEED.now,
  })

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(400_000)
    // Free ports unless PW_SOCIAL_PORT pins them.
    stack = await startStack({ base: process.env.PW_SOCIAL_PORT })
    process.env.FIRESTORE_EMULATOR_HOST = stack.firestoreHost
    admin = initializeApp({ projectId: PROJECT }, `social-e2e-${Date.now()}`)
    db = getFirestore(admin)
    for (const [id, e] of Object.entries(SEED.events)) await db.doc(`events/${id}`).set(e)
    await db.doc('items/it_bop_poster').set(SEED.items.it_bop_poster)
    ;[ana, ben, maya] = [await signUp('Ana'), await signUp('Ben'), await signUp('Maya')]
    await db.doc(`users/${ana.uid}/places/ev_bop`).set({ addedAt: SEED.now, via: 'qr' })
    await friends(ana, maya)
    await friends(ben, maya)
    // Maya is dancing from home tonight, and has a phone that takes pushes.
    await db.doc(`checkins/ev_bop_2026-12-17/people/${maya.uid}`).set({ status: 'home', expiresAt: Timestamp.fromDate(new Date('2026-12-18T06:30:00Z')) })
    await db.doc(`users/${maya.uid}/private/settings`).set({
      pushTokens: ['maya-phone'], locationConsent: false, reminders: { push: true, days: [], time: '18:30', tz: 'America/New_York' },
    })
    ;({ ctx: ctxA, page: pageA } = await phone(browser, ana))
    ;({ ctx: ctxB, page: pageB } = await phone(browser, ben))
    // Refusals and the 429 are deliberate in these tests; the browser logs them as failed loads.
    const allow = [/Failed to load resource: the server responded with a status of (400|429)/]
    errorsA = watchErrors(pageA, allow)
    errorsB = watchErrors(pageB, allow)
    await setClock(THU_9PM)
  })

  test.afterAll(async () => {
    await ctxA?.close()
    await ctxB?.close()
    if (admin) await deleteApp(admin)
    await stack?.stop()
  })

  const sw = (p: Page) => p.getByRole('switch', { name: 'Share my studio nearby' })
  async function share(p: Page, on: boolean) {
    await expect(sw(p)).toBeEnabled()
    if ((await sw(p).getAttribute('aria-checked')) !== String(on)) await sw(p).click()
    await expect(sw(p)).toHaveAttribute('aria-checked', String(on))
  }
  const row = (p: Page, d: Dancer) => p.getByTestId(`nearby-${d.handle}`)

  test('two phones in one place see each other only while both share; off or 3 h later they are gone', async () => {
    await pageA.goto('/find')
    await expect(sw(pageA)).toHaveAttribute('aria-checked', 'false')
    expect(await geoCalls(pageA)).toBe(0)
    await share(pageA, true)
    expect(await geoCalls(pageA)).toBe(1)
    await expect(pageA.getByTestId('nearby-empty')).toBeVisible()
    await expect(pageA.getByTestId('nearby-countdown')).toContainText('3 h')

    await pageB.goto('/find')
    await expect(row(pageB, ana)).toHaveCount(0) // B isn't sharing: B sees no one
    await share(pageB, true)
    await expect(row(pageB, ana)).toBeVisible()
    await pageA.reload()
    await expect(row(pageA, ben)).toBeVisible()
    await expect(row(pageA, ben)).toContainText('Who’s DJing tonight?')
    expect(await geoCalls(pageA)).toBe(0) // the reload asked nothing: the cell is on the server

    // Ben turns it off: he disappears for Ana, and sees no one himself.
    await share(pageB, false)
    await pageA.reload()
    await expect(sw(pageA)).toHaveAttribute('aria-checked', 'true')
    await expect(row(pageA, ben)).toHaveCount(0)
    await expect(row(pageB, ana)).toHaveCount(0)

    // Both on again, then the clock passes 3 hours: both are off and see no one.
    await share(pageB, true)
    await pageA.reload()
    await expect(row(pageA, ben)).toBeVisible()
    await setClock(new Date(Date.parse(THU_9PM) + 3 * 3600_000 + 60_000).toISOString())
    await pageA.reload()
    await pageB.reload()
    await expect(sw(pageA)).toHaveAttribute('aria-checked', 'false')
    await expect(sw(pageB)).toHaveAttribute('aria-checked', 'false')
    await expect(row(pageA, ben)).toHaveCount(0)
    await setClock(THU_9PM)
  })

  test('nothing in Firestore holds a coordinate; nearby holds only the cell, the expiry and the event', async () => {
    await pageA.goto('/find')
    await share(pageA, true)
    const docs = await allDocs(db)
    expect(coordinateFields(docs)).toEqual([])
    const nearby = docs.filter((d) => /^nearby\/[^/]+$/.test(d.path))
    expect(nearby.map((d) => d.path)).toContain(`nearby/${ana.uid}`)
    for (const d of nearby) {
      for (const k of Object.keys(d.data)) expect(['geohash6', 'expiresAt', 'eventId']).toContain(k)
      expect(d.data.expiresAt).toBeInstanceOf(Timestamp)
    }
  })

  test('check-in: "here" outside the geofence or the hours is refused, "home" always works, and friends see who is here', async () => {
    await pageA.goto('/e/ev_bop')
    await expect(pageA.getByRole('heading', { level: 1, name: 'Bop Night' })).toBeVisible()
    const status = pageA.getByTestId('checkin-status-ev_bop')

    // A kilometre away.
    await ctxA.setGeolocation({ latitude: VENUE.latitude + 0.01, longitude: VENUE.longitude })
    await pageA.getByRole('button', { name: 'I’m here: check in' }).click()
    await expect(status).toHaveText('you don’t seem to be at Bop Night yet')
    // At the venue, but Friday afternoon.
    await ctxA.setGeolocation(VENUE)
    await setClock('2026-12-18T19:00:00.000Z')
    await pageA.reload()
    await pageA.getByRole('button', { name: 'I’m here: check in' }).click()
    await expect(status).toHaveText('Bop Night is not on right now')
    await pageA.getByRole('button', { name: 'Dancing from home' }).click()
    await expect(status).toHaveText('You’re dancing from home tonight.')

    // Thursday night at the venue: checked in.
    await setClock(THU_9PM)
    await pageA.reload()
    await pageA.getByRole('button', { name: 'I’m here: check in' }).click()
    await expect(status).toHaveText('You’re checked in: here tonight.')
    expect(errorsA).toEqual([])

    // Ben meets Ana through nearby (no code to scan) and adds her.
    await pageA.goto('/find')
    await share(pageA, true)
    await pageB.goto('/find')
    await share(pageB, true)
    await expect(row(pageB, ana)).toBeVisible()
    await pageB.getByRole('button', { name: 'Add Ana' }).click()
    await expect(row(pageB, ana).getByRole('button', { name: 'Poke Ana' })).toBeVisible()

    // Now Ben's event page shows Ana here tonight, and Maya at home.
    await pageB.goto('/e/ev_bop')
    await expect(pageB.getByTestId(`here-${ana.handle}`)).toContainText('Here now')
    await expect(pageB.getByTestId(`here-${maya.handle}`)).toContainText('Dancing from home')
    await expect(pageB.getByRole('button', { name: 'Add to my world' })).toBeVisible()
    expect(await seriousAxe(pageB)).toEqual([])
    expect(await smallTargets(pageB)).toEqual([])
    await pageB.screenshot({ path: join(SHOTS, 'event-page.png'), fullPage: true })
  })

  test('S14: a poster code adds the place', async () => {
    await pageB.goto('/e/code/BOPNIGHT')
    await expect(pageB.getByRole('heading', { level: 1, name: 'Bop Night is in your world' })).toBeVisible()
    await expect(pageB.getByText('New place on your map')).toBeVisible()
    await expect(pageB.getByText('Every Thursday.')).toBeVisible()
    expect(await seriousAxe(pageB)).toEqual([])
    await pageB.screenshot({ path: join(SHOTS, 'S14-event-added.png'), fullPage: true })
    expect((await db.doc(`users/${ben.uid}/places/ev_bop`).get()).get('via')).toBe('qr')
    await pageB.getByRole('link', { name: 'Open Bop Night' }).click()
    await expect(pageB.getByRole('heading', { level: 1, name: 'Bop Night' })).toBeVisible()
    await expect(pageB.getByRole('button', { name: 'Add to my world' })).toHaveCount(0)
    await pageB.getByRole('link', { name: 'See it on the map' }).click()
    await expect(pageB).toHaveURL(/\/map$/)
  })

  test('S12: friends tonight, a poke with a gentle push, and 429 for a second poke the same day', async () => {
    await pageA.goto('/find')
    await share(pageA, true)
    await expect(row(pageA, ben)).toBeVisible()
    await expect(pageA.getByText('Tonight: Bop Night')).toBeVisible()
    await expect(pageA.getByRole('button', { name: 'Poke: come! Maya' })).toBeVisible()
    expect(await seriousAxe(pageA)).toEqual([])
    expect(await smallTargets(pageA)).toEqual([])
    await pageA.screenshot({ path: join(SHOTS, 'S12-find-nearby.png'), fullPage: true })

    const first = pageA.waitForResponse((r) => r.url().endsWith('/api/pokes'))
    await pageA.getByRole('button', { name: 'Poke: come! Maya' }).click()
    expect((await first).status()).toBe(200)
    await expect(pageA.getByRole('button', { name: 'Poked Maya' }).first()).toBeDisabled()
    const pushes = (await (await fetch(`${stack.web}/__pushes`)).json()) as { tokens: string[]; msg: { title: string; body: string; url: string } }[]
    expect(pushes.at(-1)).toMatchObject({ tokens: ['maya-phone'], msg: { title: 'Ana poked you from Bop Night', url: '/e/ev_bop' } })

    await pageA.reload()
    const second = pageA.waitForResponse((r) => r.url().endsWith('/api/pokes'))
    await pageA.getByRole('button', { name: 'Poke: come! Maya' }).click()
    expect((await second).status()).toBe(429)
    await expect(pageA.getByRole('status').filter({ hasText: 'You already poked them today' }).first()).toBeAttached()

    await pageA.getByRole('tab', { name: 'Tonight' }).click()
    await expect(pageA.getByTestId('tonight-ev_bop')).toContainText('On now')
    await expect(pageA.getByTestId('checkin-status-ev_bop')).toHaveText('You’re checked in: here tonight.')
    expect(await seriousAxe(pageA)).toEqual([])
    await pageA.screenshot({ path: join(SHOTS, 'S12-find-tonight.png'), fullPage: true })
    await pageA.getByRole('tab', { name: 'New' }).click()
    expect(await seriousAxe(pageA)).toEqual([])
    await pageA.screenshot({ path: join(SHOTS, 'S12-find-new.png'), fullPage: true })
    expect(errorsA).toEqual([])
    expect(errorsB).toEqual([])
  })
})
