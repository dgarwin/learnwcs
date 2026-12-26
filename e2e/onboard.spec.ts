// WS-ONBOARD: landing (S1), onboarding (S2–S6), dance card (S8) and scan (S13).
//
// 1. On the fake client (the default preview): J3 (every step but the
//    character and sign-in can be skipped, no choice offers more than 6
//    options), axe, tap targets and console on every screen, the dance-card
//    QR decoded with jsQR, sharing, "My code", and scanning with a simulated
//    camera. Screenshots go to docs/screens/onboard/.
// 2. Two phones against the real api and the Auth + Firestore emulators
//    (e2e/social/stack.ts on its own ports): J1 from B's link to B's drill in
//    ≤25 taps and under 2 minutes, the friendship on both sides, A's QR giving
//    A's own /u/ link; then J2: scanning an event poster adds the place, which
//    shows on A's map and in search.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { SEED, friendshipId } from '@8bit/shared'
import { PROJECT, ROOT, startStack, type Stack } from './social/stack.ts'
import { isEmulatorStreamNoise } from './emulator-noise.ts'

const SHOTS = join(ROOT, 'docs/screens/onboard')
mkdirSync(SHOTS, { recursive: true })

/** Firebase Auth preloads Google's sign-in helper from apis.google.com, which this test machine can't reach. */
const OFFLINE_HOSTS = /^https:\/\/(apis\.google\.com|www\.google\.com|www\.gstatic\.com)\//

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() !== 'error' || OFFLINE_HOSTS.test(m.location().url) || isEmulatorStreamNoise(m)) return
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
    [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"]')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && (r.width < 43.5 || r.height < 43.5)
      })
      .map((el) => `${el.tagName} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`))
}

async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(150)
  await page.screenshot({ path: join(SHOTS, name) })
}

/** Every choice on the screen: groups marked data-choice, and how many options each offers. */
async function choiceCounts(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-choice]')].map((g) => [g.getAttribute('data-choice'), g.querySelectorAll('button, a[href]').length] as const))
}

async function expectAtMostSixChoices(page: Page, maxGroups = 6) {
  const counts = await choiceCounts(page)
  expect(counts.length).toBeLessThanOrEqual(maxGroups)
  for (const [name, n] of counts) expect(n, `choice "${name}"`).toBeLessThanOrEqual(6)
  return counts
}

/** Decodes the dance card's QR code from a screenshot of it, as a phone camera would. */
async function decodeQr(qr: Locator): Promise<string | null> {
  const png = PNG.sync.read(await qr.screenshot())
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data ?? null
}

/**
 * A pretend camera for the scan screen: getUserMedia gives a canvas stream,
 * and BarcodeDetector "sees" whatever window.__scanText holds. CI has no
 * camera, so this is the decode being simulated; everything after it is real.
 */
const FAKE_CAMERA = () => {
  const w = window as unknown as { __scanText?: string; BarcodeDetector: unknown }
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const g = canvas.getContext('2d')!
  let n = 0
  // Keep frames coming, as a camera does.
  setInterval(() => { g.fillStyle = n++ % 2 ? '#222' : '#333'; g.fillRect(0, 0, 64, 64) }, 50)
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: async () => canvas.captureStream(10) },
  })
  w.BarcodeDetector = class {
    static async getSupportedFormats() { return ['qr_code'] }
    async detect() { return w.__scanText ? [{ rawValue: w.__scanText }] : [] }
  }
}
const pointCameraAt = (page: Page, text: string) => page.evaluate((t) => { (window as unknown as { __scanText: string }).__scanText = t }, text)

// ---------------------------------------------------------------- fake data

test.describe('onboarding on the fake client', () => {
  test.beforeEach(async ({ context }) => {
    await context.clock.setFixedTime(new Date(SEED.now))
  })

  test('J3: every step but the character and sign-in can be skipped; no choice offers more than 6 options', async ({ page }) => {
    const errors = watchErrors(page)
    // A brand-new visitor: no dancer yet, so signing up makes one (it never overwrites one).
    await page.addInitScript(() => localStorage.setItem('8bit.fakeNew', '1'))
    await page.goto('/u/maya')
    await expect(page.getByTestId('catchphrase')).toHaveText('Stretch it out!')
    await page.goto('/start?from=maya')

    // 1. Character: choices only, no skip.
    await expect(page.getByTestId('screen-start-dancer')).toBeVisible()
    // Your look has more groups than other steps: shoes, pants, shirt and chains were asked for.
    expect(await expectAtMostSixChoices(page, 9)).toEqual([['I dance', 3], ['Hair length', 2], ['Hair', 6], ['Skin', 6], ['Shoes', 2], ['Outfit', 6], ['Shirt', 2], ['Pants', 6], ['Chains', 2]])
    await expect(page.getByRole('button', { name: /skip/i })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /skip/i })).toHaveCount(0)
    await page.getByRole('link', { name: 'Next' }).click()

    // 2. Your move: five moves, skippable (floss by default).
    await expect(page.getByTestId('screen-start-move')).toBeVisible()
    expect(await expectAtMostSixChoices(page)).toEqual([['Moves', 5]])
    await page.getByTestId('move-twerk').click()
    await expect(page.getByTestId('move-twerk')).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('link', { name: 'Next' }).click()

    // 3. What are you here for? Three answers.
    await expect(page.getByTestId('screen-start-learn')).toBeVisible()
    await page.getByRole('button', { name: 'Train: I already dance' }).click()
    // Social or competitor; a competitor picks a WSDC level (six).
    await page.getByRole('button', { name: 'Competitor' }).click()
    expect(await expectAtMostSixChoices(page)).toEqual([['WSDC level', 6]])
    await page.getByRole('button', { name: 'Back' }).click()
    await page.getByRole('button', { name: 'Social dancer' }).click()

    // 4. Catchphrase: skippable.
    await expect(page.getByTestId('screen-start-catchphrase')).toBeVisible()
    expect(await expectAtMostSixChoices(page)).toEqual([['Or borrow one', 5]])
    await page.getByRole('button', { name: 'Skip for now' }).click()

    // 5. Studio: skippable.
    await expect(page.getByTestId('screen-start-studio')).toBeVisible()
    expect(await expectAtMostSixChoices(page)).toEqual([['Room', 4]])
    await page.getByRole('button', { name: 'Skip the drill for now' }).click()

    // 6. Sign-in: no skip.
    await expect(page.getByTestId('screen-start-save')).toBeVisible()
    await expectAtMostSixChoices(page)
    await expect(page.getByRole('button', { name: /skip/i })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /skip/i })).toHaveCount(0)
    // A name is needed first.
    await page.getByRole('button', { name: 'Continue with Google' }).click()
    await expect(page.getByRole('alert')).toContainText('Pick a name first')
    await page.getByRole('textbox', { name: 'Your dancer name' }).fill('Sam')
    await page.getByRole('button', { name: 'Continue with Google' }).click()

    // 7. First visit: skippable.
    await expect(page.getByTestId('screen-start-visit')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Maya’s studio' })).toBeVisible()
    await expectAtMostSixChoices(page)
    await page.getByRole('link', { name: 'Skip tour' }).click()

    // 6. Straight to where the app opens for you: Train, since they came to dance.
    await expect(page.getByTestId('screen-train')).toBeVisible()
    expect(errors).toEqual([])
  })

  const SCREENS: { path: string; testid: string; shot: string }[] = [
    { path: '/u/maya', testid: 'screen-landing', shot: 's1-landing.png' },
    { path: '/start?from=maya', testid: 'screen-start-dancer', shot: 's2-make-dancer.png' },
    { path: '/start/move', testid: 'screen-start-move', shot: 's2b-pick-move.png' },
    { path: '/start/learn', testid: 'screen-start-learn', shot: 's2c-here-for.png' },
    { path: '/start/catchphrase', testid: 'screen-start-catchphrase', shot: 's3-catchphrase.png' },
    { path: '/start/studio', testid: 'screen-start-studio', shot: 's4-starter-studio.png' },
    { path: '/start/save?from=maya', testid: 'screen-start-save', shot: 's5-save-dancer.png' },
    { path: '/start/visit?from=maya', testid: 'screen-start-visit', shot: 's6-first-visit.png' },
    { path: '/start/card', testid: 'screen-start-card', shot: 's8-dance-card.png' },
    { path: '/share/card', testid: 'screen-share', shot: 's8-share-card.png' },
    { path: '/scan', testid: 'screen-scan', shot: 's13-scan.png' },
  ]
  for (const s of SCREENS) {
    test(`axe, tap targets and console on ${s.path}`, async ({ page }) => {
      const errors = watchErrors(page)
      await page.goto(s.path)
      await expect(page.getByTestId(s.testid)).toBeVisible()
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expect(page.getByText('Loading…')).toHaveCount(0)
      if (s.path.startsWith('/start/visit')) await expect(page.getByRole('button', { name: 'Try the drill' })).toBeVisible()
      await shot(page, s.shot)
      expect(await seriousAxe(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
      expect(errors).toEqual([])
    })
  }

  test('a filled-in studio step and the save step with an inviter', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/start/studio')
    // Words without a name can't be saved yet.
    await page.getByRole('textbox', { name: 'How to do it' }).fill('Triple in place on 5 and 6')
    await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()
    await page.getByRole('textbox', { name: 'Drill name' }).fill('Anchor triples')
    await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled()
    await shot(page, 's4-starter-studio-share.png')
    expect(await seriousAxe(page)).toEqual([])
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByTestId('screen-start-save')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('S8: the card QR decodes to my own /u/ link; share falls back to copying', async ({ page, context }) => {
    const errors = watchErrors(page)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.addInitScript(() => {
      // A desktop-like browser: no share sheet, so the link is copied.
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    })
    await page.goto('/share/card')
    const qr = page.getByTestId('card-qr')
    await expect(qr).toBeVisible()
    expect(await decodeQr(qr)).toBe('https://8bitwcs.com/u/dani')
    await expect(page.getByTestId('card-link')).toHaveText('8bitwcs.com/u/dani')
    await page.getByTestId('share-sheet').click()
    await expect(page.getByRole('status')).toHaveText('Link copied. Paste it anywhere.')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://8bitwcs.com/u/dani')

    expect(await seriousAxe(page)).toEqual([])
    expect(await smallTargets(page)).toEqual([])

    // The journey events went through the analytics log, once each.
    const names = await page.evaluate(() =>
      (window as unknown as { __eightbitwcs: { log: () => { name: string }[] } }).__eightbitwcs.log().map((e) => e.name))
    expect(names.filter((n) => n === 'journey.card_shown')).toHaveLength(1)
    expect(names.filter((n) => n === 'journey.share')).toHaveLength(1)
    expect(errors).toEqual([])
  })

  test('S8: with a share sheet, the card is shared as a link (no PNG from the og service in the preview)', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __shared: unknown[] }
      w.__shared = []
      Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: ShareData) => { w.__shared.push({ ...d, files: d.files?.length ?? 0 }) } })
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
    })
    await page.goto('/start/card')
    await page.getByTestId('share-sheet').click()
    await expect(page.getByRole('status')).toContainText('shared')
    expect(await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared)).toEqual([
      { title: '8 Bit WCS', text: 'Add me on 8 Bit WCS', url: 'https://8bitwcs.com/u/dani', files: 0 },
    ])
  })

  test('S13: a scanned dance card adds the friend; a poster code goes to EventAdded; typing works without a camera', async ({ page }) => {
    const errors = watchErrors(page)
    await page.addInitScript(FAKE_CAMERA)
    await page.goto('/scan')
    await expect(page.getByText('Starting the camera…')).toHaveCount(0)
    await pointCameraAt(page, 'https://8bitwcs.com/u/omar')
    await expect(page.getByTestId('screen-studio')).toBeVisible()
    await expect(page).toHaveURL('/s/u_omar')

    await page.goto('/scan')
    await pointCameraAt(page, 'https://8bitwcs.com/e/code/BOPNIGHT')
    await expect(page.getByTestId('screen-event-added')).toBeVisible()
    await expect(page).toHaveURL('/e/code/BOPNIGHT')

    await page.goto('/scan')
    await pointCameraAt(page, 'https://example.com/not-ours')
    await expect(page.getByRole('alert')).toContainText('isn’t one of ours')
    await page.getByRole('button', { name: 'My code' }).click()
    await expect(page.getByRole('dialog', { name: 'Dani' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('S13 without a camera: the typed code form shows, and a handle or poster code works', async ({ page }) => {
    const errors = watchErrors(page)
    await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined }))
    await page.goto('/scan')
    await expect(page.getByText('No camera here')).toBeVisible()
    const box = page.getByRole('textbox', { name: 'Type the code or link under it' })
    await box.fill('BOPNIGHT')
    await page.getByRole('button', { name: 'Add to my world' }).click()
    await expect(page).toHaveURL('/e/code/BOPNIGHT')
    await page.goto('/scan')
    await box.fill('@theo')
    await page.getByRole('button', { name: 'Add to my world' }).click()
    await expect(page).toHaveURL(/\/s\/u_theo$/)
    expect(errors).toEqual([])
  })
})

// ------------------------------------------------- two phones, api, emulators

test.describe('J1 and J2 against the api and the emulators', () => {
  test.describe.configure({ mode: 'serial' })
  test.setTimeout(180_000)

  let stack: Stack
  let admin: App
  let db: Firestore
  let ctxA: BrowserContext, ctxB: BrowserContext
  let pageA: Page, pageB: Page
  let errorsA: string[], errorsB: string[]
  const B = { uid: '', handle: '', email: '', idToken: '', refreshToken: '' }
  let aUid = ''
  let aHandle = ''

  async function newPhone(browser: import('@playwright/test').Browser) {
    const ctx = await browser.newContext({
      baseURL: stack.web, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block',
    })
    // No internet here: everything outside is cut off.
    await ctx.route(/^https:\/\//, (r) => r.abort())
    await ctx.addInitScript(FAKE_CAMERA)
    return ctx
  }

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(400_000)
    // Free ports unless PW_ONBOARD_PORT pins them.
    stack = await startStack({ base: process.env.PW_ONBOARD_PORT })
    process.env.FIRESTORE_EMULATOR_HOST = stack.firestoreHost
    admin = initializeApp({ projectId: PROJECT }, `onboard-e2e-${Date.now()}`)
    db = getFirestore(admin)
    for (const [id, e] of Object.entries(SEED.events)) await db.doc(`events/${id}`).set(e)
    await db.doc('items/it_bop_warmup').set(SEED.items.it_bop_warmup)

    // B: a real account with a dancer and a drill in their studio.
    B.email = `bea-${Date.now()}@example.test`
    const res = await fetch(`http://${stack.authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: B.email, password: 'password', returnSecureToken: true }),
    })
    const b = (await res.json()) as { localId: string; idToken: string; refreshToken: string }
    Object.assign(B, { uid: b.localId, idToken: b.idToken, refreshToken: b.refreshToken, handle: `bea_${Date.now().toString(36).slice(-6)}` })
    await db.doc(`handles/${B.handle}`).set({ uid: B.uid })
    await db.doc(`users/${B.uid}`).set({
      handle: B.handle, displayName: 'Bea', role: 'follow', sprite: SEED.users.u_maya.sprite, catchphrase: 'Five, six, let’s get it!',
      studio: { room: 'loft' }, homeScene: 'dc', createdAt: SEED.now,
    })
    await db.doc('items/it_bea_drill').set({
      owner: { kind: 'user', id: B.uid }, type: 'drill', text: 'Anchor small, weight back.',
      title: 'Bea’s anchor demo', durationSec: 60, tags: ['anchor'], inStudio: true, visibility: 'public', createdAt: SEED.now,
    })

    ctxA = await newPhone(browser)
    pageA = await ctxA.newPage()
    errorsA = watchErrors(pageA)

    // B's phone, signed in as B (the Firebase user where the SDK looks for it on start).
    ctxB = await newPhone(browser)
    const user = {
      uid: B.uid, email: B.email, emailVerified: false, isAnonymous: false, displayName: 'Bea',
      providerData: [{ providerId: 'password', uid: B.email, email: B.email, displayName: null, phoneNumber: null, photoURL: null }],
      stsTokenManager: { refreshToken: B.refreshToken, accessToken: B.idToken, expirationTime: Date.now() + 50 * 60_000 },
      createdAt: String(Date.now()), lastLoginAt: String(Date.now()), apiKey: 'demo-api-key', appName: '[DEFAULT]',
    }
    await ctxB.addInitScript((u) => localStorage.setItem('firebase:authUser:demo-api-key:[DEFAULT]', JSON.stringify(u)), user)
    pageB = await ctxB.newPage()
    errorsB = watchErrors(pageB)
  })

  test.afterAll(async () => {
    await ctxA?.close()
    await ctxB?.close()
    if (admin) await deleteApp(admin)
    await stack?.stop()
  })

  test('J1: from B’s link to B’s drill in ≤25 taps and under 2 minutes; friends on both sides; A’s QR is A’s link', async () => {
    let taps = 0
    const tap = async (l: Locator) => { taps++; await l.click() }
    const type = async (l: Locator, text: string) => { taps++; await l.fill(text) }
    const t0 = Date.now()

    // S1: B's real sprite and catchphrase, with no sign-up wall.
    await pageA.goto(`/u/${B.handle}`)
    await expect(pageA.getByRole('heading', { level: 1, name: 'Bea wants to be your dance friend' })).toBeVisible()
    await expect(pageA.getByTestId('catchphrase')).toHaveText('Five, six, let’s get it!')
    await expect(pageA.getByTestId('landing-studio').locator('svg [data-owner]')).toHaveCount(1)
    const beaHair = await pageA.getByTestId('landing-studio').locator(`svg [data-owner] path[fill="${SEED.users.u_maya.sprite.hair}"]`).count()
    expect(beaHair).toBeGreaterThan(0)
    await shot(pageA, 'j1-s1-landing.png')
    await tap(pageA.getByRole('link', { name: 'Make my dancer' }))

    // S2 character.
    await expect(pageA.getByTestId('screen-start-dancer')).toBeVisible()
    await tap(pageA.getByRole('button', { name: 'Follow' }))
    await tap(pageA.getByRole('button', { name: 'Outfit colour 4' }))
    await tap(pageA.getByRole('link', { name: 'Next' }))
    // Your move: the floss, as it comes.
    await tap(pageA.getByRole('link', { name: 'Next' }))
    // Here to train, and learn WCS.
    await tap(pageA.getByRole('button', { name: 'Train: teach me West Coast Swing' }))
    // S3 catchphrase.
    await tap(pageA.getByRole('button', { name: 'One more song!' }))
    await tap(pageA.getByRole('button', { name: 'Next' }))
    // S4 studio.
    await tap(pageA.getByRole('button', { name: 'Garage' }))
    await tap(pageA.getByRole('button', { name: 'Next' }))
    // S5 sign-in with an email link (Auth emulator).
    await expect(pageA.getByTestId('screen-start-save')).toBeVisible()
    await expect(pageA.getByText('Sign in so Bea’s friendship and your studio are there on any phone', { exact: false })).toBeVisible()
    const email = `sam-${Date.now()}@example.test`
    await type(pageA.getByRole('textbox', { name: 'Your dancer name' }), 'Sam')
    await type(pageA.getByRole('textbox', { name: 'Email me a sign-in link' }), email)
    await tap(pageA.getByRole('button', { name: 'Send' }))
    await expect(pageA.getByTestId('email-sent')).toContainText(email)
    const anon = await pageA.evaluate(() => Object.keys(localStorage).length)
    expect(anon).toBeGreaterThan(0)

    // Open the link from the "email" (not a tap in the app).
    const codes = (await (await fetch(`http://${stack.authHost}/emulator/v1/projects/${PROJECT}/oobCodes`)).json()) as { oobCodes: { email: string; oobLink: string; requestType: string }[] }
    const link = codes.oobCodes.find((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN')
    expect(link).toBeTruthy()
    await pageA.goto(`/start/save${new URL(link!.oobLink).search}`)

    // S6: B's studio tour, then B's drill.
    await expect(pageA.getByTestId('screen-start-visit')).toBeVisible({ timeout: 30_000 })
    await expect(pageA.getByText('Bea’s studio')).toBeVisible()
    await expect(pageA.getByRole('button', { name: 'Try the drill' })).toBeVisible()
    await shot(pageA, 'j1-s6-first-visit.png')
    expect(await seriousAxe(pageA)).toEqual([])
    await tap(pageA.getByRole('button', { name: 'Try the drill' }))
    await expect(pageA.getByTestId('screen-content')).toBeVisible()
    await expect(pageA.getByTestId('content-title')).toHaveText('Bea’s anchor demo')
    await shot(pageA, 'j1-s7-content.png')

    const ms = Date.now() - t0
    expect(taps).toBeLessThanOrEqual(25)
    expect(ms).toBeLessThan(120_000)
    test.info().annotations.push({ type: 'J1', description: `${taps} taps, ${(ms / 1000).toFixed(1)} s` })

    // The account: linked (not anonymous), with the handle claimed and the profile saved.
    const accounts = (await (await fetch(`http://${stack.authHost}/identitytoolkit.googleapis.com/v1/accounts:lookup?key=demo-api-key`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, body: JSON.stringify({ email: [email] }),
    })).json()) as { users?: { localId: string; email?: string }[] }
    aUid = accounts.users?.[0]?.localId ?? ''
    expect(aUid).not.toBe('')
    const profile = (await db.doc(`users/${aUid}`).get()).data()!
    expect(profile).toMatchObject({ displayName: 'Sam', role: 'follow', catchphrase: 'One more song!', studio: { room: 'garage' }, move: 'floss', focus: 'train' })
    aHandle = profile.handle as string
    expect((await db.doc(`handles/${aHandle}`).get()).get('uid')).toBe(aUid)

    // The friendship, on both sides: one document both can find, and each sees the other.
    const fs = await db.doc(`friendships/${friendshipId(aUid, B.uid)}`).get()
    expect(fs.exists).toBe(true)
    expect(fs.data()).toMatchObject({ a: [aUid, B.uid].sort()[0], b: [aUid, B.uid].sort()[1], via: 'link' })
    const [asA, asB] = await Promise.all([
      db.collection('friendships').where('a', '==', aUid).get().then(async (x) => [...x.docs, ...(await db.collection('friendships').where('b', '==', aUid).get()).docs]),
      db.collection('friendships').where('a', '==', B.uid).get().then(async (x) => [...x.docs, ...(await db.collection('friendships').where('b', '==', B.uid).get()).docs]),
    ])
    // A's other friend is Tom, everyone's first friend, made at onboarding.
    expect(asA.map((d) => d.id).sort()).toEqual([fs.id, friendshipId(aUid, 'u_tom')].sort())
    expect(asB.map((d) => d.id)).toEqual([fs.id])
    await pageB.goto(`/s/${aUid}`)
    await expect(pageB.getByTestId('screen-studio')).toBeVisible()
    await expect(pageB.getByRole('heading', { level: 1 })).toContainText('Sam')

    // S8: A's dance card QR, read from a screenshot with jsQR, is A's own /u/ link.
    await pageA.goto('/start/card')
    const qr = pageA.getByTestId('card-qr')
    await expect(qr).toBeVisible()
    expect(await decodeQr(qr)).toBe(`https://8bitwcs.com/u/${aHandle}`)
    await shot(pageA, 'j1-s8-dance-card.png')
    expect(await seriousAxe(pageA)).toEqual([])

    // The journey, in order, once each.
    const names = await pageA.evaluate(() =>
      (window as unknown as { __eightbitwcs: { log: () => { name: string }[] } }).__eightbitwcs.log().map((e) => e.name).filter((n) => n.startsWith('journey.')))
    const order = ['journey.link_opened', 'journey.character_made', 'journey.account', 'journey.friend_made', 'journey.first_visit', 'journey.first_content', 'journey.card_shown']
    expect(order.map((n) => names.indexOf(n))).toEqual([...order.map((n) => names.indexOf(n))].sort((x, y) => x - y))
    for (const n of order) expect(names.filter((x) => x === n), n).toHaveLength(1)

    expect(errorsA).toEqual([])
    expect(errorsB).toEqual([])
  })

  test('Not now: a dancer with no sign-in, on this phone; saving it later from Settings keeps the same account', async ({ browser }) => {
    const ctx = await newPhone(browser)
    const page = await ctx.newPage()
    const errors = watchErrors(page)
    try {
      await page.goto('/start')
      await expect(page.getByTestId('screen-start-dancer')).toBeVisible()
      await page.getByRole('link', { name: 'Next' }).click()
      await page.goto('/start/save')
      await page.getByRole('textbox', { name: 'Your dancer name' }).fill('Gus')
      await page.getByTestId('save-later').click()
      await expect(page.getByTestId('screen-start-visit')).toBeVisible({ timeout: 30_000 })

      // Saved, under the rules and the api, as an anonymous account: no email anywhere.
      const mine = await db.collection('users').where('displayName', '==', 'Gus').get()
      expect(mine.size).toBe(1)
      const uid = mine.docs[0].id
      expect((await db.doc(`handles/${mine.docs[0].get('handle')}`).get()).get('uid')).toBe(uid)

      // It works like any dancer: add a drill of their own.
      await page.goto('/library/add')
      await page.getByLabel('Name').fill('Gus’s anchors')
      await page.getByRole('button', { name: 'Add drill' }).click()
      await expect(page).toHaveURL(/\/c\/it_|\/library/)
      await expect.poll(async () => (await db.collection('items').where('owner.id', '==', uid).get()).size).toBe(1)

      // Settings offers to save it, and hides Log out (that would lose it).
      await page.goto('/settings')
      await expect(page.getByTestId('settings-save')).toBeVisible()
      await expect(page.getByTestId('log-out')).toHaveCount(0)
      await page.getByTestId('settings-save').click()
      await expect(page.getByTestId('screen-settings-save')).toBeVisible()
      const email = `gus-${Date.now()}@example.test`
      await page.getByRole('textbox', { name: /email me a sign-in link/i }).fill(email)
      await page.getByRole('button', { name: 'Send' }).click()
      await expect(page.getByTestId('email-sent')).toContainText(email)
      const codes = (await (await fetch(`http://${stack.authHost}/emulator/v1/projects/${PROJECT}/oobCodes`)).json()) as { oobCodes: { email: string; oobLink: string; requestType: string }[] }
      const link = codes.oobCodes.find((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN')
      expect(link).toBeTruthy()
      await page.goto(`/settings/save${new URL(link!.oobLink).search}`)
      await expect(page.getByTestId('save-progress-done')).toContainText('Saved.', { timeout: 30_000 })

      // The same account, now with the email: nothing moved.
      const accounts = (await (await fetch(`http://${stack.authHost}/identitytoolkit.googleapis.com/v1/accounts:lookup?key=demo-api-key`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, body: JSON.stringify({ email: [email] }),
      })).json()) as { users?: { localId: string }[] }
      expect(accounts.users?.[0]?.localId).toBe(uid)
      await page.getByRole('link', { name: 'Done' }).click()
      await expect(page.getByTestId('log-out')).toBeVisible()
      await expect(page.getByTestId('settings-save')).toHaveCount(0)
      await expect(page.getByTestId('settings-email')).toContainText(email)
      expect(errors).toEqual([])
    } finally {
      await ctx.close()
    }
  })

  test('J2: scanning an event poster adds the place; it shows on the map and in search', async () => {
    await pageA.goto('/scan')
    await expect(pageA.getByTestId('screen-scan')).toBeVisible()
    await pointCameraAt(pageA, 'https://8bitwcs.com/e/code/BOPNIGHT')
    await expect(pageA.getByTestId('screen-event-added')).toBeVisible()
    await expect(pageA.getByRole('heading', { level: 1, name: 'Bop Night is in your world' })).toBeVisible({ timeout: 20_000 })
    expect((await db.doc(`users/${aUid}/places/ev_bop`).get()).exists).toBe(true)

    await pageA.goto('/friends')
    await expect(pageA.getByTestId('map-canvas')).toHaveAttribute('data-ready', '1', { timeout: 20_000 })
    await expect(pageA.getByTestId('map-nodes').getByRole('button', { name: 'Bop Night, Event' })).toHaveCount(1)
    await expect(pageA.getByTestId('map-nodes').getByRole('button', { name: /^Bea, Friend/ })).toHaveCount(1)

    await pageA.goto('/friends/search')
    await pageA.getByRole('searchbox', { name: 'Search the map' }).fill('bo')
    await expect(pageA.getByTestId('map-search-results').getByRole('link', { name: /Bop Night/ })).toBeVisible()
    expect(errorsA).toEqual([])
  })
})
