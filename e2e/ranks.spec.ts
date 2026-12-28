// WS-RANKS, S22 Ranks, S23 Me and S24 Share board at 390×844 on the fake
// data: boards and tabs, the calendar, sharing (picture, else link copied),
// axe finds nothing serious, every tap target is at least 44×44, and there
// are no console errors. Saves screenshots to docs/screens/ranks/.
// Run on its own port with PW_PORT (e.g. PW_PORT=4391 npx playwright test e2e/ranks.spec.ts).
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SEED, scoring } from '@8bit/shared'
import { createApp } from '../services/og/src/app.ts'
import { memoryStore } from '../services/og/src/store.ts'

const SHOTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'screens', 'ranks')
mkdirSync(SHOTS, { recursive: true })

// No service worker: its image fetches would skip page.route (the og stand-in).
test.use({ timezoneId: 'America/New_York', serviceWorkers: 'block' })

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"]')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && (r.width < 43.5 || r.height < 43.5)
      })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}"`),
  )
}

async function axe(page: Page) {
  const res = await new AxeBuilder({ page }).analyze()
  return res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`)
}

/** The og service on the seed world answers /img/** as Hosting would send it there. */
async function withOg(page: Page, origin: string) {
  const og = createApp({ store: memoryStore(), origin, log: () => {}, shell: async () => '' })
  await page.route(/\/img\//, async (route: Route) => {
    const url = new URL(route.request().url())
    const res = await og.request(url.pathname + url.search)
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) })
  })
}

async function start(page: Page, path: string) {
  // The seed world's clock, so the calendar shows the seed's four weeks.
  await page.clock.setFixedTime(new Date(SEED.now))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(path)
}

const shot = async (page: Page, name: string) => {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(SHOTS, name), fullPage: true })
}

const name = (uid: string) => (uid === SEED.me ? 'You' : SEED.users[uid as keyof typeof SEED.users].displayName)

/** u_me's days and minutes this calendar month, as the Me stats show them. */
function meMonth(): { days: number; minutes: number } {
  const today = SEED.now.slice(0, 10)
  const mine = Object.entries(SEED.days).filter(([k]) => k.startsWith('u_me/') && k.slice(5, 12) === today.slice(0, 7) && k.slice(5) <= today)
  return {
    days: mine.filter(([, d]) => d.seconds > 0).length,
    minutes: Math.ceil(mine.reduce((n, [, d]) => n + d.seconds, 0) / 60),
  }
}

test('S22 Leaderboards: friends, local and global boards on one screen, from History', async ({ page }) => {
  const errors = watchErrors(page)
  await start(page, '/ranks')
  await page.getByTestId('open-leaderboards').click()
  await expect(page).toHaveURL(/\/leaderboards$/)
  const screen = page.getByTestId('screen-ranks')
  await expect(screen.getByRole('heading', { level: 1, name: 'Leaderboards' })).toBeVisible()
  await expect(screen.getByRole('heading', { level: 2 })).toHaveText(['Friends', 'Local', 'Global'])
  await expect(page.getByRole('navigation', { name: 'Boards' })).toHaveCount(0)

  // Friends: me and my friends, in board order (days, minutes, name).
  const friendIds = Object.values(SEED.friendships).flatMap((f) => (f.a === SEED.me ? [f.b] : f.b === SEED.me ? [f.a] : []))
  const expected = scoring.sortBoard([SEED.me, ...friendIds].map((uid) => ({ uid, ...SEED.stats[uid as keyof typeof SEED.stats], displayName: SEED.users[uid as keyof typeof SEED.users].displayName })))
  const board = page.getByTestId('board-friends')
  await expect(board).toHaveAttribute('data-scope', 'friends')
  const podium = board.getByTestId('podium')
  await expect(podium.locator('li')).toHaveCount(3)
  // Drawn 2nd, 1st, 3rd.
  await expect(podium.locator('li b')).toHaveText([1, 0, 2].map((i) => name(expected[i].uid)))
  // Only the top three on this screen: all three boards fit on a phone.
  await expect(page.getByTestId('board-rest')).toHaveCount(0)
  await expect(page.getByTestId('board-more-global')).toBeInViewport()
  await expect(page.locator('body')).not.toContainText(/you[’']re last|streak|missed/i)
  await shot(page, 'S22-ranks-friends.png')
  expect(await axe(page), 'axe serious/critical').toEqual([])
  expect(await smallTargets(page), 'tap targets under 44×44').toEqual([])

  // See all: the whole friends board, in order.
  await page.getByTestId('board-more-friends').click()
  await expect(page).toHaveURL(/\/leaderboards\/friends$/)
  const full = page.getByTestId('board-friends')
  await expect(full.getByTestId('board-rest').locator('li')).toHaveText(
    expected.slice(3).map((r, i) => new RegExp(`^${i + 4}${name(r.uid)}${r.days28} days?`)),
  )
  await expect(full).not.toContainText('Sam')
  await shot(page, 'S22-ranks-friends-all.png')
  expect(await axe(page), 'axe serious/critical (all)').toEqual([])
  await page.goBack()

  // Local: everyone within 100 miles who set a location (Omar is in New York, Lena in Philadelphia).
  await page.getByTestId('board-more-local').click()
  const local = page.getByTestId('board-local')
  await expect(local).toHaveAttribute('data-scope', 'local-u_me')
  await expect(local).toContainText('Jun')
  await expect(local).not.toContainText('Omar')
  await expect(local).not.toContainText('Lena')
  await shot(page, 'S22-ranks-local.png')
  await page.goBack()

  // Global: everyone, Omar too.
  const global = page.getByTestId('board-global')
  await expect(global).toHaveAttribute('data-scope', 'global')
  await page.getByTestId('board-more-global').click()
  await expect(page.getByTestId('board-global')).toContainText('Omar')
  await shot(page, 'S22-ranks-global.png')
  expect(await smallTargets(page)).toEqual([])
  expect(errors).toEqual([])
})

test('S23 Me: days and drills, calendar, recent practice; no minutes', async ({ page }) => {
  const errors = watchErrors(page)
  // History: no tabs, one button to the leaderboards.
  await start(page, '/ranks')
  await expect(page.getByRole('heading', { level: 1, name: 'History' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Boards' })).toHaveCount(0)
  await expect(page.getByTestId('open-leaderboards')).toHaveCount(1)
  const stats = page.getByTestId('my-stats')
  await expect(stats.getByTestId('stat-days')).toHaveText(String(meMonth().days))
  // The seed's sessions name no drills: practice days, 0 drills.
  await expect(stats.getByTestId('stat-drills')).toHaveText('0')
  await expect(stats.getByTestId('stat-week')).toHaveText('0')
  await expect(stats).not.toContainText(/min/)
  await expect(page.getByTestId('open-log')).toHaveCount(1)
  await expect(page.getByRole('link', { name: 'Practice log' })).toHaveCount(0)

  const cal = page.getByTestId('calendar')
  await expect(cal.locator('li')).toHaveCount(28)
  await expect(cal.locator('li').first()).toHaveAttribute('data-day', '2026-11-23')
  await expect(cal.locator('li[data-day="2026-12-14"]')).toHaveClass(/rk-today/)
  await expect(cal.locator('li[data-day="2026-12-14"]')).toHaveAttribute('data-shade', 'some')
  await expect(cal.locator('li[data-day="2026-12-12"]')).toHaveAttribute('data-shade', 'rest')
  await expect(cal.locator('li[data-day="2026-12-15"]')).toHaveAttribute('data-shade', 'ahead')
  await expect(cal.locator('li[data-day="2026-12-13"]')).toContainText('Sunday, December 13: practiced')
  await expect(page.getByTestId('weeks')).toHaveCount(0)
  await expect(page.getByText('Minutes each week')).toHaveCount(0)
  const recent = page.getByTestId('recent-practice')
  await expect(recent.getByRole('listitem')).toHaveCount(5)
  await expect(recent.getByRole('link', { name: 'See all practice' })).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/moves|learned|streak|missed/i)
  await shot(page, 'S23-ranks-me.png')
  expect(await axe(page), 'axe serious/critical').toEqual([])
  expect(await smallTargets(page), 'tap targets under 44×44').toEqual([])
  expect(errors).toEqual([])
})

test('S24 Share board: the og picture, the share sheet with the file, else the link copied', async ({ page, baseURL }) => {
  const errors = watchErrors(page)
  await withOg(page, baseURL!)
  await page.addInitScript(() => {
    const w = window as unknown as { shared: unknown[]; copied: string[] }
    w.shared = []
    w.copied = []
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => void w.copied.push(t) }, configurable: true })
    Object.defineProperty(navigator, 'canShare', { value: (d: ShareData) => !!d.files?.length, configurable: true })
    Object.defineProperty(navigator, 'share', {
      value: async (d: ShareData) => void w.shared.push({ url: d.url, files: d.files?.map((f) => [f.name, f.type, f.size]) }),
      configurable: true,
    })
  })
  await start(page, '/leaderboards')
  await page.getByTestId('screen-ranks').getByRole('link', { name: 'Share my board' }).click()
  await expect(page).toHaveURL(/\/share\/board$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Share your board' })).toBeVisible()
  const img = page.getByTestId('share-image')
  await expect(img).toHaveAttribute('src', '/img/board/friends-sbdemo00000000000000000000000000me.png?size=story')
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => [el.complete, el.naturalWidth, el.naturalHeight])).toEqual([true, 1080, 1920])
  await shot(page, 'S24-share-board.png')
  expect(await axe(page), 'axe serious/critical').toEqual([])
  expect(await smallTargets(page), 'tap targets under 44×44').toEqual([])

  await page.getByTestId('share-sheet').click()
  await expect(page.getByTestId('share-outcome')).toHaveText(/Shared/)
  const shared = await page.evaluate(() => (window as unknown as { shared: { url: string; files: [string, string, number][] }[] }).shared)
  expect(shared).toHaveLength(1)
  expect(shared[0].url).toBe('https://trainwcs.com/u/dani')
  expect(shared[0].files[0][1]).toBe('image/png')
  expect(shared[0].files[0][2]).toBeGreaterThan(1000)

  // The Local board (by the share id, never the uid), and a browser that can't share files: the link is copied.
  await page.getByRole('group', { name: 'Which board' }).getByRole('button', { name: 'Local' }).click()
  await expect(img).toHaveAttribute('src', '/img/board/local-sbdemo00000000000000000000000000me.png?size=story')
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }))
  await page.getByTestId('share-sheet').click()
  await expect(page.getByTestId('share-outcome')).toHaveText('Link copied. Paste it anywhere.')
  expect(await page.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual(['https://trainwcs.com/u/dani'])
  const saved = page.waitForEvent('download')
  await page.getByTestId('share-save').click()
  expect((await saved).suggestedFilename()).toBe('wcstrainer-board-local-sbdemo00000000000000000000000000me.png')
  await expect(page.getByTestId('share-outcome')).toHaveText('Saved. Look in your photos or downloads.')
  expect(errors).toEqual([])
})

test('S24 without the og service: no look-alike, it says so and Share still sends the link', async ({ page }) => {
  const errors = watchErrors(page)
  await page.route(/\/img\//, (route) => route.fulfill({ status: 404, body: '' }))
  await start(page, '/share/board?board=global')
  await expect(page.getByTestId('share-picture-wait')).toContainText('The picture didn’t load')
  await expect(page.getByTestId('share-sheet')).toBeEnabled()
  await shot(page, 'S24-share-board-fallback.png')
  expect(await axe(page), 'axe serious/critical').toEqual([])
  // The 404 for the picture is the only console error, and expected here.
  expect(errors.filter((e) => !/404|Failed to load resource/.test(e))).toEqual([])
})
