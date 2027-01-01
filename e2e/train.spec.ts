// WS-TRAIN: Train (S15) in two parts, Practice, the drill player (S16),
// session done (S18), the library and editing in it (S19) and the circuit
// editor (S21).
//
// 1. Against the fake client (the default preview on PW_PORT): each screen
//    passes axe (no serious or critical), 44×44 tap targets and zero console
//    errors, and is screenshotted at 390×844 to docs/screens/train/. The page
//    clock is installed, so a drill's minute runs out on demand.
// 2. Against the emulators (the same stack as e2e/social/stack.ts, on its own
//    ports: free ones, or pinned with PW_TRAIN_STACK_PORT): pick a drill on
//    Practice and do it, and session done shows days and minutes while the
//    session document lands in users/{uid}/sessions; then J6: Ana builds a
//    4-step circuit and makes it public, Ben finds it in her studio and saves it,
//    the total equals the sum of the steps, and editing works under the rules
//    (Ana's in place, Ben's as his own copy).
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

/** Start the drill (no camera here), so Complete shows. */
async function startDrill(page: Page) {
  await page.getByTestId('screen-start').click()
  await expect(page.getByTestId('player-next')).toBeVisible()
}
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

  test('Train: three ways; Practice: pick a drill and a collection, play them, counted in drills; session done shows days and drills', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/train')
    await expect(page.getByRole('heading', { level: 1, name: 'Practice' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Smart practice', 'Quick practice', 'Saved practice'])
    await expect(page.getByTestId('part-practice')).toHaveAttribute('data-ready', 'yes')
    await checkScreen(page, 'S15-train.png')
    expect(await page.textContent('body')).not.toMatch(NO_GUILT)
    await page.getByTestId('way-saved').click()

    await expect(page.getByRole('heading', { level: 1, name: 'Saved practice' })).toBeVisible()
    // Collections first (Type), then drills.
    await expect(page.getByTestId('sort-by')).toHaveValue('type')
    await page.getByTestId('pick-it_rio_anchor').getByRole('button', { name: /^Anchor triple, 8 counts/ }).click()
    // Nothing to time: drills are counted.
    await expect(page.getByRole('button', { name: /More time|Less time/ })).toHaveCount(0)
    await page.getByTestId('pick-ci_rio_warmup').getByRole('button', { name: /^Ten-minute warm-up/ }).click()
    await expect(page.getByTestId('practice-start')).toHaveText('Start · 4 drills')
    await checkScreen(page, 'S15-practice.png')
    await page.getByTestId('practice-start').click()

    // S16: the drill first (its instructions), then Start and Skip; Complete once started. No timer.
    await expect(page.getByText('1 of 4', { exact: true })).toBeVisible()
    await expect(page.getByTestId('current-drill')).toContainText('Anchor triple, 8 counts')
    // The drill first: its instructions, then Start and Skip. Complete once you've started.
    await expect(page.getByTestId('drill-camera')).toHaveCount(0)
    await expect(page.getByTestId('screen-start')).toHaveText('Start')
    await expect(page.getByTestId('player-next')).toHaveCount(0)
    await expect(page.getByTestId('player-skip')).toHaveText('Skip')
    await expect(page.getByTestId('drill-timer')).toHaveCount(0)
    await expect(page.getByTestId('beat-badge')).toHaveCount(0)
    // The drill takes the room until the camera starts.
    const box = await page.getByTestId('current-drill').boundingBox()
    expect(box!.height).toBeGreaterThan(page.viewportSize()!.height * 0.4)
    await checkScreen(page, 'S16-drill-player.png')
    await page.clock.runFor(2_000)
    await startDrill(page)
    await page.getByTestId('player-next').click()
    await expect(page.getByTestId('current-drill')).toContainText('Walk-walk on the line')
    // The page clock drives animation frames too, so it moves on a little before each tap.
    await expect(page.getByTestId('player-where')).toHaveText('Drill 2 of 4 · Ten-minute warm-up')
    await expect(page.getByTestId('up-next')).toContainText('Anchor triple, 8 counts')
    for (const next of ['Anchor triple, 8 counts', 'Sugar push stretch', null]) {
      await page.clock.runFor(1_000)
      await startDrill(page)
      await page.getByTestId('player-next').click()
      if (next) await expect(page.getByTestId('current-drill')).toContainText(next)
    }

    // S18: days and minutes only.
    await expect(page.getByTestId('screen-session-done')).toBeVisible()
    await expect(page.getByTestId('done-days')).toHaveText(/^\d+ days?$/)
    await expect(page.getByTestId('done-drills')).toHaveText(/^\d+ drills?$/)
    // 94 seconds of practice: minutes round up.
    await expect(page.getByText('That counts. Every day does.')).toBeVisible()
    expect(await page.textContent('body')).not.toMatch(NO_GUILT)
    await checkScreen(page, 'S18-session-done.png')
    expect(errors).toEqual([])
  })

  test('logging practice is the same screen and lands on the same session done', async ({ page }) => {
    const errors = watchErrors(page)
    // No button for it on Train any more (Quick practice logs without a drill); the screen stays.
    await page.goto('/train/play?mode=log')
    await expect(page.getByText(/For how long/)).toHaveCount(0)
    await expect(page.getByRole('img')).toHaveCount(0)
    await page.getByRole('radiogroup', { name: 'Your collections' }).getByRole('radio').first().click()
    await checkScreen(page, 'S15-log-practice.png')
    await page.getByRole('button', { name: 'Other' }).click()
    await expect(page.getByTestId('log-submit')).toBeDisabled()
    await page.getByTestId('log-note').fill('Social at Bop Night')
    await page.getByTestId('log-submit').click()
    await expect(page.getByTestId('done-drills')).toHaveText(/^\d+ drills?$/)
    expect(errors).toEqual([])
  })

  test('library: drills and collections in one list, type, tag and name-or-tag search, and editing', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/library')
    const list = page.getByTestId('library-list')
    await expect(list.getByRole('listitem')).toHaveCount(4)
    await expect(page.getByTestId('lib-ci_rio_warmup')).toHaveAttribute('data-kind', 'circuit')
    await checkScreen(page, 'S19-library.png')
    // Add: a drill, a collection or a bulk import.
    await page.getByTestId('library-add').click()
    const add = page.getByRole('dialog', { name: 'Add to your library' })
    for (const name of ['Drill', 'Collection', 'Bulk import']) await expect(add.getByRole('link', { name })).toBeVisible()
    await checkScreen(page, 'S19-library-add.png')
    await add.getByRole('button', { name: 'Close' }).click()
    // Type, as a sort: collections first.
    await page.getByTestId('sort-by').selectOption('type')
    await expect(list.getByRole('listitem').first()).toHaveAttribute('data-kind', 'circuit')
    // Tags: any number.
    await page.getByTestId('library-tags').click()
    const tags = page.getByRole('dialog', { name: 'Tags' })
    await tags.getByRole('checkbox', { name: /#anchor/ }).check()
    await checkScreen(page, 'S19-library-tags.png')
    await tags.getByRole('button', { name: 'Done' }).click()
    await expect(list).toContainText('Anchor triple, 8 counts')
    await expect(list).not.toContainText('Walk-walk on the line')
    await page.getByTestId('library-tags').click()
    await tags.getByRole('button', { name: 'Clear' }).click()
    await tags.getByRole('button', { name: 'Done' }).click()
    await page.getByLabel('Search by name or tag').fill('walk')
    await expect(list.getByRole('listitem')).toHaveCount(1)
    await page.getByLabel('Search by name or tag').fill('#footwork')
    await expect(list).toContainText('Walk-walk on the line')

    // Someone else's drill: a change becomes your own copy in its place.
    await page.getByLabel('Search by name or tag').fill('')
    await list.getByRole('link', { name: /^Anchor triple, 8 counts/ }).click()
    await page.getByRole('link', { name: 'Edit', exact: true }).click()
    await expect(page.getByTestId('copy-note')).toBeVisible()
    await checkScreen(page, 'S19-edit-drill.png')
    await page.getByLabel('Name').fill('My anchor triple')
    await page.getByLabel('Link (optional)').fill('https://youtu.be/TESTVIDEO01')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page).toHaveURL(/\/library$/)
    await expect(list).toContainText('My anchor triple')
    // Theirs stays alongside: the warm-up circuit still uses it.
    await expect(list).toContainText('Anchor triple, 8 counts')

    // A circuit opens its own page: its drills in order, Start and Edit.
    await page.getByRole('link', { name: /^Ten-minute warm-up/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Ten-minute warm-up' })).toBeVisible()
    await expect(page.getByTestId('circuit-drills').getByRole('listitem')).toHaveCount(3)
    await checkScreen(page, 'S21-circuit.png')
    await page.getByTestId('circuit-edit').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Edit collection' })).toBeVisible()
    await expect(page.getByTestId('step-3')).toContainText('Sugar push stretch')
    await checkScreen(page, 'S21-edit-circuit.png')
    expect(errors).toEqual([])
  })

  test('collection builder: drills only, tick several, a new one made here, reorder, durations; the total is the sum', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/circuits/new')
    await page.getByRole('textbox', { name: 'Name' }).fill('Morning triples')
    await page.getByRole('button', { name: '+ Add drills' }).click()
    const pick = page.getByTestId('circuit-candidates')
    await expect(pick.getByRole('button')).toHaveCount(3)
    for (const t of ['Anchor triple, 8 counts', 'Walk-walk on the line', 'Sugar push stretch']) {
      await pick.getByRole('button', { name: new RegExp(t) }).click()
    }
    await checkScreen(page, 'S21-add-drills.png')
    await page.getByRole('button', { name: 'Add 3 drills' }).click()
    await page.getByRole('button', { name: '+ Add drills' }).click()
    await page.getByTestId('picker-new-drill').click()
    await page.getByTestId('new-drill-video').fill('https://youtu.be/TESTVIDEO01')
    await page.getByRole('textbox', { name: 'Drill name' }).fill('Sugar tuck prep')
    await page.getByRole('button', { name: 'Make and add' }).click()
    await expect(page.getByTestId('step-4')).toContainText('Sugar tuck prep')
    await page.getByRole('button', { name: 'Move Sugar tuck prep up' }).click()
    await expect(page.getByTestId('circuit-total')).toHaveText('4 drills')
    await checkScreen(page, 'S21-circuit-builder.png')
    await page.getByRole('button', { name: 'Save collection' }).click()
    await expect(page).toHaveURL(/\/library$/)
    await expect(page.getByTestId('library-list')).toContainText('Morning triples')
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
    // The coaches' public drills, saved in Ana's library.
    for (const id of ['it_rio_anchor', 'it_rio_sugar', 'it_wren_walk']) {
      await db.doc(`items/${id}`).set(SEED.items[id as keyof typeof SEED.items])
      await db.doc(`users/${ana.uid}/library/${id}`).set({ kind: 'item', id, tags: [], savedAt: SEED.now })
    }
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

  test('pick a drill on Practice and do it: session done shows days and drills and the session is written', async ({ browser }) => {
    const { page, errors } = await phone(browser, ana)
    await page.goto('/train/practice')
    await page.getByTestId('pick-it_rio_anchor').getByRole('button', { name: /^Anchor triple, 8 counts/ }).click()
    await expect(page.getByTestId('practice-start')).toHaveText('Start · 1 drill')
    await page.getByTestId('practice-start').click()
    await expect(page.getByTestId('current-drill')).toContainText('Anchor triple, 8 counts')
    // A minute later (Date only: the SDK's timers keep running), tap Finish: no timer ends it for you.
    await page.clock.setFixedTime(new Date(Date.now() + 60_000))
    await startDrill(page)
    await page.getByTestId('player-next').click()

    await expect(page.getByTestId('screen-session-done')).toBeVisible()
    await expect(page.getByTestId('done-days')).toHaveText('1 day')
    await expect(page.getByTestId('done-drills')).toHaveText(/^\d+ drills?$/)

    const sessions = await db.collection(`users/${ana.uid}/sessions`).get()
    expect(sessions.size).toBe(1)
    const s = sessions.docs[0].data()
    expect(s.kind).toBe('item')
    expect(s.seconds).toBeGreaterThanOrEqual(60)
    expect(s.items).toEqual(['it_rio_anchor'])
    expect(Object.keys(s).sort()).toEqual(['items', 'kind', 'seconds', 'startedAt', 'tz'])
    // No spaced-repetition schedule any more.
    expect((await db.collection(`users/${ana.uid}/drills`).get()).size).toBe(0)
    // The client wrote no day credit or stats: that's the jobs' work.
    expect((await db.collection(`users/${ana.uid}/days`).get()).size).toBe(0)

    // How did it feel? Hard: saved as the drill's latest rating, with the session's time.
    const rate = page.getByRole('group', { name: 'How did Anchor triple, 8 counts feel?' })
    await rate.getByRole('button', { name: 'Hard' }).click()
    await expect(rate.getByRole('button', { name: 'Hard' })).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await db.doc(`users/${ana.uid}/assessments/it_rio_anchor`).get()).data()).toMatchObject({ rating: 'hard', at: s.startedAt, reps: 1, history: [{ rating: 'hard', at: s.startedAt }] })
    // Practice shows it on the drill, and sorts by it: hardest first.
    await page.goto('/train/practice')
    await expect(page.getByTestId('feel-it_rio_anchor')).toHaveText('Hard · today')
    await page.getByTestId('sort-by').selectOption('difficulty')
    await expect(page.getByTestId('practice-list').getByRole('listitem').first()).toHaveAttribute('data-testid', 'pick-it_rio_anchor')
    expect(errors).toEqual([])
  })

  test('J6: Ana builds and publishes a 4-step collection; Ben finds it in her studio and saves it; the total is the sum', async ({ browser }) => {
    const a = await phone(browser, ana)
    await a.page.goto('/circuits/new')
    await a.page.getByRole('textbox', { name: 'Name' }).fill('Ana’s warm-up')
    // Only drills: Ana's note isn't offered. Her new drill is made right here.
    await a.page.getByRole('button', { name: '+ Add drills' }).click()
    const pick = a.page.getByTestId('circuit-candidates')
    await expect(pick.getByRole('button', { name: /Breathe on 5/ })).toHaveCount(0)
    await a.page.getByTestId('picker-new-drill').click()
    await a.page.getByTestId('new-drill-video').fill('https://youtu.be/TESTVIDEO01')
    await a.page.getByRole('textbox', { name: 'Drill name' }).fill('Breathe on 5 and 6')
    await a.page.getByRole('button', { name: 'Make and add' }).click()
    await expect(a.page.getByTestId('step-1')).toContainText('Breathe on 5 and 6')
    await a.page.getByRole('button', { name: '+ Add drills' }).click()
    for (const t of ['Anchor triple, 8 counts', 'Walk-walk on the line', 'Sugar push stretch']) {
      await pick.getByRole('button', { name: new RegExp(t) }).click()
    }
    await a.page.getByRole('button', { name: 'Add 3 drills' }).click()
    await a.page.getByRole('button', { name: 'Move Sugar push stretch up' }).click()
    await expect(a.page.getByTestId('circuit-total')).toHaveText('4 drills')
    await expect(a.page.getByRole('switch', { name: /studio|public/i })).toHaveCount(0)
    await a.page.getByRole('button', { name: 'Save collection' }).click()
    await expect(a.page).toHaveURL(/\/library$/)

    const circuits = await db.collection('circuits').where('owner.id', '==', ana.uid).get()
    expect(circuits.size).toBe(1)
    const c = circuits.docs[0]
    const steps = c.get('steps') as { itemId: string; seconds: number }[]
    const breathe = steps[0].itemId
    expect((await db.doc(`items/${breathe}`).get()).get('type')).toBe('drill')
    expect(steps.slice(1).map((x) => x.itemId)).toEqual(['it_rio_anchor', 'it_rio_sugar', 'it_wren_walk'])
    // New collections are hers alone; she makes it public on its page, which makes her own drill in it public too.
    expect(c.get('visibility')).toBe('private')
    await a.page.goto(`/circuits/${c.id}`)
    await a.page.getByRole('switch', { name: 'Make public' }).click()
    await expect(a.page.getByRole('switch', { name: 'Make public' })).toHaveAttribute('aria-checked', 'true')
    await expect.poll(async () => (await c.ref.get()).get('visibility')).toBe('public')
    expect((await c.ref.get()).get('published')).toBe(true)
    await expect.poll(async () => (await db.doc(`items/${breathe}`).get()).get('visibility')).toBe('public')
    expect(c.get('totalSec')).toBe(steps.reduce((s, x) => s + x.seconds, 0))

    const b = await phone(browser, ben)
    await b.page.goto(`/s/${ana.uid}`)
    const list = b.page.getByTestId('library-list')
    await expect(list).toContainText('Ana’s warm-up')
    await list.getByRole('button', { name: 'Save Ana’s warm-up to your library' }).click()
    await expect(list.getByRole('button', { name: 'Ana’s warm-up: saved to your library' })).toBeVisible()
    const saved = await db.doc(`users/${ben.uid}/library/${c.id}`).get()
    expect(saved.data()?.kind).toBe('circuit')
    // Ben sees it on Practice with the same total.
    await b.page.goto('/train/practice')
    await expect(b.page.getByTestId(`pick-${c.id}`)).toContainText('Ana’s warm-up')
    await expect(b.page.getByTestId(`pick-${c.id}`)).toContainText('Collection · 4 drills')
    // Saving the circuit brought its drills into Ben's library.
    await expect.poll(async () => (await db.doc(`users/${ben.uid}/library/${breathe}`).get()).exists).toBe(true)

    // Ana renames hers in place, under the rules.
    await a.page.goto('/library')
    await a.page.getByRole('link', { name: /^Ana’s warm-up/ }).click()
    await a.page.getByTestId('circuit-edit').click()
    await a.page.getByRole('textbox', { name: 'Name' }).fill('Ana’s long warm-up')
    await a.page.getByRole('button', { name: 'Save changes' }).click()
    await expect(a.page).toHaveURL(new RegExp(`/circuits/${c.id}$`))
    await expect.poll(async () => (await db.doc(`circuits/${c.id}`).get()).get('name')).toBe('Ana’s long warm-up')

    // Ben can't change Ana's: dropping a step saves his own copy in its place.
    await b.page.goto(`/circuits/new?edit=${c.id}`)
    await expect(b.page.getByTestId('copy-note')).toBeVisible()
    await b.page.getByRole('button', { name: 'Remove Breathe on 5 and 6' }).click()
    await b.page.getByRole('button', { name: 'Save changes' }).click()
    await expect(b.page).toHaveURL(/\/library$/)
    const bens = await db.collection('circuits').where('owner.id', '==', ben.uid).get()
    expect(bens.size).toBe(1)
    expect((bens.docs[0].get('steps') as { itemId: string }[]).map((x) => x.itemId)).toEqual(['it_rio_anchor', 'it_rio_sugar', 'it_wren_walk'])
    expect((await db.doc(`users/${ben.uid}/library/${c.id}`).get()).exists).toBe(false)
    expect((await db.doc(`users/${ben.uid}/library/${bens.docs[0].id}`).get()).exists).toBe(true)
    expect((await db.doc(`circuits/${c.id}`).get()).get('steps')).toHaveLength(4)
    expect(a.errors).toEqual([])
    expect(b.errors).toEqual([])
  })
})
