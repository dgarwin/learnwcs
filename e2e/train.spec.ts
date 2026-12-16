// WS-TRAIN: Train (S15), the drill player (S16), rating (S17), session done
// (S18), the library (S19) and the circuit builder (S21).
//
// 1. Against the fake client (the default preview on PW_PORT): each screen
//    passes axe (no serious or critical), 44×44 tap targets and zero console
//    errors, and is screenshotted at 390×844 to docs/screens/train/. The page
//    clock is installed, so a drill's minute runs out on demand.
// 2. Against the emulators (the same stack as e2e/social/stack.ts, on its own
//    ports: free ones, or pinned with PW_TRAIN_STACK_PORT): pick a budget, do a drill,
//    rate it, and session done shows days and minutes while the session
//    document lands in users/{uid}/sessions; then J6: Ana builds a 4-step
//    circuit and publishes it, Ben finds it in her studio and saves it, and the
//    total equals the sum of the steps.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { SEED, friendshipId } from '@8bit/shared'
import { PROJECT, ROOT, startStack, type Stack } from './social/stack.ts'
import { isEmulatorStreamNoise } from './emulator-noise.ts'

const SHOTS = join(ROOT, 'docs/screens/train')
mkdirSync(SHOTS, { recursive: true })

/** Firebase Auth preloads Google's sign-in helper from apis.google.com, which this test machine can't reach. */
const OFFLINE_HOSTS = /^https:\/\/apis\.google\.com\//

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() !== 'error' || OFFLINE_HOSTS.test(m.location().url) || isEmulatorStreamNoise(m)) return
    errors.push(`console: ${m.text()} (${m.location().url})`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"], [role="switch"]')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && (r.width < 43.5 || r.height < 43.5)
      })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`))
}

/** axe (serious and critical only), tap targets, and an optional screenshot. */
async function checkScreen(page: Page, shot?: string) {
  await expect(page.getByText('Loading…')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  const axe = await new AxeBuilder({ page }).exclude('iframe').analyze()
  const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  expect(await smallTargets(page), 'tap targets under 44×44').toEqual([])
  if (shot) await page.screenshot({ path: join(SHOTS, shot) })
}

const NO_GUILT = /streak|missed|you haven|moves? learned|learned a new move/i

// ---------------------------------------------------------------- fake data

test.describe('training screens on the fake client', () => {
  test.use({ serviceWorkers: 'block' })
  test.beforeEach(async ({ page }) => {
    // Nothing leaves the machine: embeds and images get a stub.
    await page.route(/^https?:\/\/(?!localhost)/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' }))
    await page.clock.install({ time: new Date(SEED.now) })
  })

  test('pick a budget, do smart drills, rate them, and session done shows days and minutes', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/train')
    await expect(page.getByRole('heading', { level: 1, name: 'Train' })).toBeVisible()
    await page.getByTestId('way-smart').click()
    await page.getByRole('button', { name: '5 min' }).click()
    await expect(page.getByTestId('due-drills')).toContainText('Sugar push stretch')
    await checkScreen(page, 'S15-train.png')
    expect(await page.textContent('body')).not.toMatch(NO_GUILT)
    await page.getByTestId('start-smart').click()

    // S16: the timer counts down, and the beat badge keeps time with the music off.
    await expect(page.getByTestId('drill-timer')).toHaveText('1:00')
    await expect(page.getByTestId('current-drill')).toContainText('Anchor triple, 8 counts')
    await page.clock.runFor(18_000)
    await expect(page.getByTestId('drill-timer')).toHaveText('0:42')
    const beat = Number(await page.getByTestId('beat-badge').getAttribute('data-beat'))
    expect(beat).toBeGreaterThanOrEqual(25) // 92 bpm for ~18 s ≈ 27 beats
    expect(beat).toBeLessThanOrEqual(29)
    await checkScreen(page, 'S16-drill-player.png')
    // The minute runs out by itself and asks how it felt (S17).
    await page.clock.runFor(43_000)
    await expect(page.getByRole('heading', { level: 1, name: 'How did “Anchor triple, 8 counts” feel?' })).toBeVisible()
    await checkScreen(page, 'S17-rate.png')
    await page.getByRole('button', { name: /^Just right/ }).click()

    await expect(page.getByTestId('current-drill')).toContainText('Sugar push stretch')
    await page.clock.runFor(5_000)
    await page.getByRole('button', { name: 'Done with this one' }).click()
    await page.getByRole('button', { name: 'That’s enough for today' }).click()

    // S18: days and minutes only.
    await expect(page.getByTestId('screen-session-done')).toBeVisible()
    await expect(page.getByTestId('done-days')).toHaveText(/^\d+ days?$/)
    await expect(page.getByTestId('done-minutes')).toHaveText(/^\d+ min$/)
    // 66 seconds of practice: minutes round up.
    await expect(page.getByText(/NICE WORK · 2 MINUTES/)).toBeVisible()
    expect(await page.textContent('body')).not.toMatch(NO_GUILT)
    await checkScreen(page, 'S18-session-done.png')
    expect(errors).toEqual([])
  })

  test('logging practice is the same screen and lands on the same session done', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/train')
    await page.getByTestId('way-log').click()
    await expect(page.getByTestId('log-minutes')).toHaveText('1 min')
    await expect(page.getByRole('img')).toHaveCount(0)
    await page.getByRole('radiogroup', { name: 'Your circuits' }).getByRole('radio').first().click()
    await page.getByRole('button', { name: '+5' }).click()
    await checkScreen(page, 'S15-log-practice.png')
    await page.getByRole('button', { name: 'Other' }).click()
    await expect(page.getByTestId('log-submit')).toBeDisabled()
    await page.getByTestId('log-note').fill('Social at Bop Night')
    await page.getByRole('button', { name: 'Log 6 minutes' }).click()
    await expect(page.getByTestId('done-minutes')).toHaveText(/^\d+ min$/)
    expect(errors).toEqual([])
  })

  test('library: type, tag and search filters', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/library')
    const list = page.getByTestId('library-list')
    await expect(list.getByRole('listitem')).toHaveCount(5)
    await checkScreen(page, 'S19-library.png')
    await page.getByRole('button', { name: 'Drills' }).click()
    await expect(list.getByRole('listitem')).toHaveCount(3)
    await page.getByRole('button', { name: /^All/ }).click()
    await page.getByRole('button', { name: '#anchor' }).click()
    await expect(list).toContainText('Anchor triple, 8 counts')
    await expect(list).not.toContainText('Walk-walk on the line')
    await page.getByRole('button', { name: '#anchor' }).click()
    await page.getByLabel('Search your library').fill('walk')
    await expect(list.getByRole('listitem')).toHaveCount(1)
    expect(errors).toEqual([])
  })

  test('circuit builder: 4 steps, reorder, durations; the total is the sum', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/circuits/new')
    await page.getByRole('textbox', { name: 'Name' }).fill('Morning triples')
    for (const t of ['Anchor triple, 8 counts', 'Walk-walk on the line', 'Sugar push stretch', 'Stretch and anchor demo']) {
      await page.getByRole('button', { name: '+ Add from my library' }).click()
      await page.getByTestId('circuit-candidates').getByRole('button', { name: new RegExp(t) }).click()
    }
    await page.getByRole('button', { name: '15 seconds more for Walk-walk on the line' }).click()
    await page.getByRole('button', { name: 'Move Stretch and anchor demo up' }).click()
    const lens = await page.locator('[data-testid$="-len"]').allTextContents()
    const sum = lens.reduce((s, l) => s + Number(l.split(':')[0]) * 60 + Number(l.split(':')[1]), 0)
    expect(sum).toBe(60 + 75 + 212 + 90)
    await expect(page.getByTestId('circuit-total')).toHaveText(`${Math.floor(sum / 60)}:${String(sum % 60).padStart(2, '0')} total`)
    await checkScreen(page, 'S21-circuit-builder.png')
    await page.getByRole('button', { name: 'Save circuit' }).click()
    await expect(page).toHaveURL(/\/train\/circuits$/)
    await expect(page.getByTestId('train-circuits')).toContainText('Morning triples')
    expect(errors).toEqual([])
  })
})

// ------------------------------------------------------------- emulators

interface Dancer {
  uid: string
  handle: string
  name: string
  email: string
  idToken: string
  refreshToken: string
}

test.describe('training against the emulators', () => {
  test.describe.configure({ mode: 'serial' })
  test.setTimeout(120_000)

  let stack: Stack
  let admin: App
  let db: Firestore
  let ana: Dancer, ben: Dancer
  const contexts: BrowserContext[] = []

  async function signUp(name: string): Promise<Dancer> {
    const email = `${name.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`
    const res = await fetch(`http://${stack.authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'password', returnSecureToken: true }),
    })
    const b = (await res.json()) as { localId: string; idToken: string; refreshToken: string }
    const handle = `${name.toLowerCase()}_${b.localId.slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`
    await db.doc(`handles/${handle}`).set({ uid: b.localId })
    await db.doc(`users/${b.localId}`).set({
      handle, displayName: name, role: 'both', sprite: name === 'Ana' ? SEED.users.u_priya.sprite : SEED.users.u_jun.sprite,
      catchphrase: name === 'Ana' ? 'Anchor’s away!' : 'One more song?', studio: { room: 'den' }, homeScene: 'dc', createdAt: SEED.now,
    })
    return { uid: b.localId, handle, name, email, idToken: b.idToken, refreshToken: b.refreshToken }
  }

  /** A phone signed in as `d`: the Firebase Auth user is put where the SDK looks for it on start. */
  async function phone(browser: Browser, d: Dancer) {
    const ctx = await browser.newContext({
      baseURL: stack.web, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block',
    })
    contexts.push(ctx)
    const now = Date.now()
    const user = {
      uid: d.uid, email: d.email, emailVerified: false, isAnonymous: false, displayName: d.name,
      providerData: [{ providerId: 'password', uid: d.email, email: d.email, displayName: null, phoneNumber: null, photoURL: null }],
      stsTokenManager: { refreshToken: d.refreshToken, accessToken: d.idToken, expirationTime: now + 50 * 60_000 },
      createdAt: String(now), lastLoginAt: String(now), apiKey: 'demo-api-key', appName: '[DEFAULT]',
    }
    await ctx.addInitScript((u) => localStorage.setItem('firebase:authUser:demo-api-key:[DEFAULT]', JSON.stringify(u)), user)
    const page = await ctx.newPage()
    return { page, errors: watchErrors(page) }
  }

  test.beforeAll(async () => {
    test.setTimeout(400_000)
    // Free ports unless PW_TRAIN_STACK_PORT pins them.
    stack = await startStack({ base: process.env.PW_TRAIN_STACK_PORT })
    process.env.FIRESTORE_EMULATOR_HOST = stack.firestoreHost
    admin = initializeApp({ projectId: PROJECT }, `train-e2e-${Date.now()}`)
    db = getFirestore(admin)
    ;[ana, ben] = [await signUp('Ana'), await signUp('Ben')]
    await db.doc(`friendships/${friendshipId(ana.uid, ben.uid)}`).set({
      a: ana.uid < ben.uid ? ana.uid : ben.uid, b: ana.uid < ben.uid ? ben.uid : ana.uid, via: 'qr', createdAt: SEED.now,
    })
    // The coaches' public drills, saved in Ana's library, one already practised.
    for (const id of ['it_rio_anchor', 'it_rio_sugar', 'it_wren_walk']) {
      await db.doc(`items/${id}`).set(SEED.items[id as keyof typeof SEED.items])
      await db.doc(`users/${ana.uid}/library/${id}`).set({ kind: 'item', id, tags: [], savedAt: SEED.now })
    }
    await db.doc(`users/${ana.uid}/drills/it_rio_sugar`).set({
      ease: 2.5, intervalDays: 3, reps: 2, due: new Date(Date.now() + 2 * 86_400_000).toISOString(), lastRating: 'right',
    })
    // And one of her own, so the circuit mixes her content and others'.
    await db.doc('items/it_ana_note').set({
      owner: { kind: 'user', id: ana.uid }, type: 'note', title: 'Breathe on 5', text: 'Long exhale into the anchor.',
      tags: ['anchor'], inStudio: true, visibility: 'friends', createdAt: SEED.now,
    })
    await db.doc(`users/${ana.uid}/library/it_ana_note`).set({ kind: 'item', id: 'it_ana_note', tags: [], savedAt: SEED.now })
  })

  test.afterAll(async () => {
    for (const c of contexts) await c.close()
    if (admin) await deleteApp(admin)
    await stack?.stop()
  })

  test('pick a budget, do a drill, rate it: session done shows days and minutes and the session is written', async ({ browser }) => {
    const { page, errors } = await phone(browser, ana)
    await page.goto('/train/smart')
    await page.getByRole('button', { name: '5 min' }).click()
    await expect(page.getByTestId('due-drills')).toContainText('Anchor triple, 8 counts')
    await page.getByTestId('start-smart').click()
    await expect(page.getByTestId('current-drill')).toContainText(/Anchor triple, 8 counts|Walk-walk on the line/)
    const first = (await page.getByTestId('current-drill').locator('h2').textContent())!.trim()
    // A minute and a bit later (Date only: the SDK's timers keep running).
    await page.clock.setFixedTime(new Date(Date.now() + 70_000))
    await expect(page.getByRole('heading', { level: 1, name: `How did “${first}” feel?` })).toBeVisible()
    await page.getByRole('button', { name: /^Just right/ }).click()
    await page.getByRole('button', { name: 'Back' }).click()

    await expect(page.getByTestId('screen-session-done')).toBeVisible()
    await expect(page.getByTestId('done-days')).toHaveText('1 day')
    await expect(page.getByTestId('done-minutes')).toHaveText(/^2 min$/) // a minute and a bit rounds up

    const sessions = await db.collection(`users/${ana.uid}/sessions`).get()
    expect(sessions.size).toBe(1)
    const s = sessions.docs[0].data()
    expect(s.kind).toBe('smart')
    expect(s.seconds).toBeGreaterThanOrEqual(60)
    expect(s.items[0]).toBe(first === 'Anchor triple, 8 counts' ? 'it_rio_anchor' : 'it_wren_walk')
    expect(Object.keys(s).sort()).toEqual(['items', 'kind', 'seconds', 'startedAt', 'tz'])
    const drill = await db.doc(`users/${ana.uid}/drills/${s.items[0]}`).get()
    expect(drill.data()?.lastRating).toBe('right')
    // The client wrote no day credit or stats: that's the jobs' work.
    expect((await db.collection(`users/${ana.uid}/days`).get()).size).toBe(0)
    expect(errors).toEqual([])
  })

  test('J6: Ana builds and publishes a 4-step circuit; Ben finds it in her studio and saves it; the total is the sum', async ({ browser }) => {
    const a = await phone(browser, ana)
    await a.page.goto('/circuits/new')
    await a.page.getByRole('textbox', { name: 'Name' }).fill('Ana’s warm-up')
    for (const t of ['Breathe on 5', 'Anchor triple, 8 counts', 'Walk-walk on the line', 'Sugar push stretch']) {
      await a.page.getByRole('button', { name: '+ Add from my library' }).click()
      await a.page.getByTestId('circuit-candidates').getByRole('button', { name: new RegExp(t) }).click()
    }
    await a.page.getByRole('button', { name: '15 seconds more for Breathe on 5' }).click()
    await a.page.getByRole('button', { name: 'Move Sugar push stretch up' }).click()
    await expect(a.page.getByTestId('circuit-total')).toHaveText('4:45 total') // 75 + 60 + 90 + 60
    await expect(a.page.getByRole('switch', { name: 'Publish to my studio' })).toHaveAttribute('aria-checked', 'true')
    await a.page.getByRole('button', { name: 'Save circuit' }).click()
    await expect(a.page).toHaveURL(/\/train\/circuits$/)

    const circuits = await db.collection('circuits').where('owner.id', '==', ana.uid).get()
    expect(circuits.size).toBe(1)
    const c = circuits.docs[0]
    const steps = c.get('steps') as { itemId: string; seconds: number }[]
    expect(steps.map((x) => x.itemId)).toEqual(['it_ana_note', 'it_rio_anchor', 'it_rio_sugar', 'it_wren_walk'])
    expect(c.get('published')).toBe(true)
    expect(c.get('totalSec')).toBe(steps.reduce((s, x) => s + x.seconds, 0))
    expect(c.get('totalSec')).toBe(285)

    const b = await phone(browser, ben)
    await b.page.goto(`/s/${ana.uid}`)
    const list = b.page.getByTestId('studio-circuits')
    await expect(list).toContainText('Ana’s warm-up')
    await list.getByRole('button', { name: 'Save Ana’s warm-up to your library' }).click()
    await expect(list.getByRole('button', { name: 'Ana’s warm-up: saved to your library' })).toBeVisible()
    const saved = await db.doc(`users/${ben.uid}/library/${c.id}`).get()
    expect(saved.data()?.kind).toBe('circuit')
    // Ben sees it on his Train picker with the same total.
    await b.page.goto('/train/circuits')
    await expect(b.page.getByTestId('train-circuits')).toContainText('Ana’s warm-up')
    await expect(b.page.getByTestId('train-circuits')).toContainText('From Ana · 4 steps')
    await expect(b.page.getByTestId('train-circuits')).toContainText('5 min')
    expect(a.errors).toEqual([])
    expect(b.errors).toEqual([])
  })
})
