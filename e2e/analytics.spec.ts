// WS-ANALYTICS (Gate 3):
//
// 1. A scripted J1 against the real api and the Auth + Firestore emulators
//    (e2e/social/stack.ts on its own ports, api with the in-memory sink):
//    B's link -> character -> account -> first visit -> share -> scan ->
//    day-2 and day-7 returns. The collector gets each funnel event exactly
//    once, in order, for A's uid, with entry "friend" and no private data;
//    the funnel (TypeScript and infra/analytics/funnel.sql on SQLite) counts
//    one user through every step.
// 2. On the fake client (the default preview on PW_PORT): the feedback
//    prompt appears after the 3rd session, and never again after it is
//    answered, or dismissed. Screenshots go to docs/screens/analytics/.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { SEED } from '@8bit/shared'
import { FUNNEL_STEPS } from '../services/api/src/routes/analyticsEvents.ts'
import { funnel } from '../services/api/src/routes/analyticsFunnel.ts'
import type { EventRow } from '../services/api/src/routes/analyticsEvents.ts'
import { PROJECT, ROOT, startStack, type Stack } from './social/stack.ts'
import { isEmulatorStreamNoise } from './emulator-noise.ts'

const SHOTS = join(ROOT, 'docs/screens/analytics')
mkdirSync(SHOTS, { recursive: true })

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

/** A pretend camera, as in e2e/onboard.spec.ts: BarcodeDetector "sees" window.__scanText. */
const FAKE_CAMERA = () => {
  const w = window as unknown as { __scanText?: string; BarcodeDetector: unknown }
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const g = canvas.getContext('2d')!
  let n = 0
  setInterval(() => { g.fillStyle = n++ % 2 ? '#222' : '#333'; g.fillRect(0, 0, 64, 64) }, 50)
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => canvas.captureStream(10) } })
  w.BarcodeDetector = class {
    static async getSupportedFormats() { return ['qr_code'] }
    async detect() { return w.__scanText ? [{ rawValue: w.__scanText }] : [] }
  }
}
/** A phone with a share sheet that shares links. */
const SHARE_SHEET = () => {
  Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} })
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false })
}

/** The funnel SQL, run on SQLite over the collected rows. */
function sqlFunnel(rows: EventRow[]) {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite')
  const db = new DatabaseSync(':memory:')
  db.exec("ATTACH ':memory:' AS analytics")
  db.exec('CREATE TABLE analytics.events (uid TEXT, name TEXT, ts TEXT, received_at TEXT, entry TEXT, props TEXT)')
  const ins = db.prepare('INSERT INTO analytics.events VALUES (?, ?, ?, ?, ?, ?)')
  for (const r of rows) ins.run(r.uid, r.name, r.ts, r.received_at, r.entry, r.props)
  const out = db.prepare(readFileSync(join(ROOT, 'infra/analytics/funnel.sql'), 'utf8')).all() as Record<string, unknown>[]
  db.close()
  return Object.fromEntries(out.map((r) => [r.entry, Object.fromEntries(FUNNEL_STEPS.map((s) => [s, Number(r[s])]))]))
}

// ------------------------------------------------- J1 against the collector

test.describe('J1 funnel events reach the collector', () => {
  test.describe.configure({ mode: 'serial' })
  test.setTimeout(240_000)

  let stack: Stack
  let admin: App
  let db: Firestore
  let ctx: BrowserContext
  let page: Page
  let errors: string[]
  const B = { uid: '', handle: '' }
  const C = { uid: '', handle: '' }

  const rows = async () => (await (await fetch(`${stack.web}/__analytics`)).json()) as EventRow[]

  async function dancer(who: { uid: string; handle: string }, name: string) {
    const res = await fetch(`http://${stack.authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: `${name.toLowerCase()}-${Date.now()}@example.test`, password: 'password', returnSecureToken: true }),
    })
    who.uid = ((await res.json()) as { localId: string }).localId
    who.handle = `${name.toLowerCase()}_${Date.now().toString(36).slice(-6)}`
    await db.doc(`handles/${who.handle}`).set({ uid: who.uid })
    await db.doc(`users/${who.uid}`).set({
      handle: who.handle, displayName: name, role: 'follow', sprite: SEED.users.u_maya.sprite, catchphrase: 'Five, six, let’s get it!',
      studio: { room: 'loft' }, homeScene: 'dc', createdAt: SEED.now,
    })
  }

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(400_000)
    process.env.PW_SOCIAL_PORT = process.env.PW_ANALYTICS_PORT ?? '4792'
    stack = await startStack()
    process.env.FIRESTORE_EMULATOR_HOST = stack.firestoreHost
    admin = initializeApp({ projectId: PROJECT }, `analytics-e2e-${Date.now()}`)
    db = getFirestore(admin)
    await dancer(B, 'Bea')
    await dancer(C, 'Cam')
    await db.doc('items/it_bea_video').set({
      owner: { kind: 'user', id: B.uid }, type: 'video', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', provider: 'youtube',
      title: 'Bea’s anchor demo', durationSec: 212, tags: ['anchor'], inStudio: true, visibility: 'friends', createdAt: SEED.now,
    })
    ctx = await browser.newContext({
      baseURL: stack.web, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block',
    })
    await ctx.route(/^https:\/\//, (r) => r.abort())
    await ctx.addInitScript(FAKE_CAMERA)
    await ctx.addInitScript(SHARE_SHEET)
    page = await ctx.newPage()
    errors = watchErrors(page)
  })

  test.afterAll(async () => {
    await ctx?.close()
    if (admin) await deleteApp(admin)
    await stack?.stop()
  })

  test('each funnel step is sent once, in order, and the funnel counts one user all the way', async () => {
    // Link opened (B's link), character made.
    await page.goto(`/u/${B.handle}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Bea wants to be your dance friend' })).toBeVisible()
    await page.getByRole('link', { name: 'Make my dancer' }).click()
    await expect(page.getByTestId('screen-start-dancer')).toBeVisible()
    await page.getByRole('button', { name: 'Follow' }).click()
    await page.getByRole('link', { name: 'Next' }).click()
    await expect(page.getByTestId('screen-start-move')).toBeVisible()
    await page.getByRole('link', { name: 'Next' }).click()
    await page.getByRole('button', { name: 'Meme with friends' }).click()
    await page.getByRole('button', { name: 'Skip for now' }).click()
    await page.getByRole('button', { name: 'Skip sharing for now' }).click()

    // Account, with an email link from the Auth emulator.
    await expect(page.getByTestId('screen-start-save')).toBeVisible()
    const email = `sam-${Date.now()}@example.test`
    await page.getByRole('textbox', { name: 'Your dancer name' }).fill('Sam')
    await page.getByRole('textbox', { name: 'Email me a sign-in link' }).fill(email)
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByTestId('email-sent')).toContainText(email)
    const codes = (await (await fetch(`http://${stack.authHost}/emulator/v1/projects/${PROJECT}/oobCodes`)).json()) as { oobCodes: { email: string; oobLink: string; requestType: string }[] }
    const link = codes.oobCodes.find((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN')!
    await page.goto(`/start/save${new URL(link.oobLink).search}`)

    // First visit: B's studio.
    await expect(page.getByTestId('screen-start-visit')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('Bea’s studio')).toBeVisible()
    const accounts = (await (await fetch(`http://${stack.authHost}/identitytoolkit.googleapis.com/v1/accounts:lookup?key=demo-api-key`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, body: JSON.stringify({ email: [email] }),
    })).json()) as { users?: { localId: string }[] }
    const aUid = accounts.users?.[0]?.localId ?? ''
    expect(aUid).not.toBe('')

    // First share: the dance card through the share sheet.
    await page.goto('/start/card')
    await page.getByRole('button', { name: 'Share my card' }).click()
    await expect(page.getByRole('status')).toContainText('shared')

    // First scan: Cam's dance card.
    await page.goto('/scan')
    await expect(page.getByTestId('screen-scan')).toBeVisible()
    await page.evaluate((t) => { (window as unknown as { __scanText: string }).__scanText = t }, `https://8bitwcs.com/u/${C.handle}`)
    await expect(page.getByTestId('screen-studio')).toBeVisible({ timeout: 20_000 })

    const sent = async (n: number) => {
      await expect.poll(async () => (await rows()).filter((r) => r.uid === aUid).length, { timeout: 20_000 }).toBe(n)
    }
    await sent(6)

    // Day 2 and day 7: the app opened a day, then six days, after the account was made.
    const reopen = async (hoursAgo: number) => {
      await db.doc(`users/${aUid}`).update({ createdAt: new Date(Date.now() - hoursAgo * 3600_000).toISOString() })
      await page.goto('/')
      await expect(page.getByTestId('screen-map')).toBeVisible()
    }
    await reopen(26)
    await sent(7)
    await reopen(6 * 24 + 2)
    await sent(8)
    // Opening again (and later still) sends nothing new.
    await reopen(30 * 24)
    await page.reload()
    await expect(page.getByTestId('screen-map')).toBeVisible()
    await page.waitForTimeout(1500)

    const mine = (await rows()).filter((r) => r.uid === aUid)
    // Exactly once each, in order: as the collector received them, and by the phone's clock.
    expect(mine.map((r) => r.name)).toEqual([...FUNNEL_STEPS])
    expect([...mine].sort((x, y) => x.ts.localeCompare(y.ts)).map((r) => r.name)).toEqual([...FUNNEL_STEPS])
    expect(new Set(mine.map((r) => r.entry))).toEqual(new Set(['friend']))
    expect(JSON.parse(mine.find((r) => r.name === 'first_scan')!.props)).toEqual({ side: 'received', kind: 'user' })
    // 26 hours back is day 2 or 3 depending on the hour; 6 days and 2 hours back is day 7 or 8.
    expect((JSON.parse(mine.find((r) => r.name === 'day2_return')!.props) as { day: number }).day).toBeGreaterThanOrEqual(2)
    expect((JSON.parse(mine.find((r) => r.name === 'day7_return')!.props) as { day: number }).day).toBeGreaterThanOrEqual(7)
    // Pseudonymous: no email, handle or coordinates anywhere in what was stored.
    const stored = JSON.stringify(mine)
    expect(stored).not.toContain('@')
    expect(stored).not.toContain(B.handle)
    expect(stored).not.toContain(C.handle)
    expect(stored).not.toMatch(/lat|lng|-?\d{1,3}\.\d{4,}/)
    test.info().annotations.push({ type: 'collected', description: mine.map((r) => `${r.name}@${r.ts}`).join(', ') })

    // The funnel: one friend-link user through all eight steps, in TypeScript and in SQL.
    const one = Object.fromEntries(FUNNEL_STEPS.map((s) => [s, 1]))
    expect(funnel(mine)).toEqual({ friend: one })
    expect(sqlFunnel(mine)).toEqual({ friend: one })

    expect(errors).toEqual([])
  })
})

// ------------------------------------------------- feedback on the fake client

test.describe('the feedback prompt', () => {
  // No fixed clock here: each logged session is told apart by its start time.

  /** Logs a minute of practice and lands on session done (S18). */
  async function logSession(page: Page) {
    await page.goto('/train/play?mode=log&min=1')
    await page.getByRole('button', { name: 'Other' }).click()
    await page.getByTestId('log-note').fill('Social dancing')
    await page.getByRole('button', { name: 'Log 1 minute' }).click()
    await expect(page.getByTestId('done-minutes')).toHaveText(/^\d+ min$/)
  }
  const prompt = (page: Page) => page.getByTestId('feedback-prompt')
  const outbox = (page: Page) => page.evaluate(() =>
    (window as unknown as { __eightbitwcs: { outbox: () => { name: string; props?: Record<string, unknown> }[] } }).__eightbitwcs.outbox())

  test('appears after the 3rd session; answered, it never appears again', async ({ page }) => {
    const errors = watchErrors(page)
    await logSession(page)
    await expect(prompt(page)).toHaveCount(0)
    await logSession(page)
    await page.waitForTimeout(300)
    await expect(prompt(page)).toHaveCount(0)
    await logSession(page)
    await expect(prompt(page)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'How’s 8 Bit WCS feeling?' })).toBeVisible()
    await prompt(page).scrollIntoViewIfNeeded()
    await shot(page, 's18-feedback-prompt.png')
    expect(await seriousAxe(page)).toEqual([])
    expect(await smallTargets(page)).toEqual([])
    expect(await page.textContent('body')).not.toMatch(/streak|missed|you haven/i)

    await page.getByRole('button', { name: 'Finding my feet' }).click()
    await page.getByRole('textbox', { name: /Anything else/ }).fill('More slow songs please! Write me at sam@example.com')
    await prompt(page).scrollIntoViewIfNeeded()
    await shot(page, 's18-feedback-choice.png')
    expect(await seriousAxe(page)).toEqual([])
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByTestId('feedback-thanks')).toBeVisible()
    await page.getByTestId('feedback-thanks').scrollIntoViewIfNeeded()
    await shot(page, 's18-feedback-thanks.png')

    // The answer waits for the collector as one feedback event, the email taken out of the note.
    const fb = (await outbox(page)).filter((e) => e.name === 'feedback')
    expect(fb).toEqual([expect.objectContaining({ name: 'feedback', props: { choice: 'finding_my_feet', sessions: 3, note: 'More slow songs please! Write me at …' } })])

    await logSession(page)
    await page.waitForTimeout(300)
    await expect(prompt(page)).toHaveCount(0)
    await logSession(page)
    await page.waitForTimeout(300)
    await expect(prompt(page)).toHaveCount(0)
    expect((await outbox(page)).filter((e) => e.name === 'feedback')).toHaveLength(1)
    expect(errors).toEqual([])
  })

  test('dismissed after the 3rd session, it never appears again and sends nothing', async ({ page }) => {
    const errors = watchErrors(page)
    for (let i = 0; i < 3; i++) await logSession(page)
    await expect(prompt(page)).toBeVisible()
    await page.getByRole('button', { name: 'Not now', exact: true }).click()
    await expect(prompt(page)).toHaveCount(0)
    for (let i = 0; i < 2; i++) {
      await logSession(page)
      await page.waitForTimeout(300)
      await expect(prompt(page)).toHaveCount(0)
    }
    expect((await outbox(page)).filter((e) => e.name === 'feedback')).toEqual([])
    expect(errors).toEqual([])
  })
})
