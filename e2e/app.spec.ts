// Gate 0, front-end shell: every route renders at 390×844 with zero console
// errors, the tab bar moves between the four areas, and back works.
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ROUTES, shotName } from './routes.ts'

const SHOTS = join(dirname(fileURLToPath(import.meta.url)), 'screenshots')
mkdirSync(SHOTS, { recursive: true })

/** Collects console errors and uncaught page errors for the whole test. */
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

/** Visible tap targets smaller than 44×44 CSS px. */
async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"]')]
      // Links inside a sentence are exempt (WCAG 2.5.8 "inline"), as in launch.spec.ts.
      .filter((el) => !(el.tagName === 'A' && el.closest('p')))
      .filter((el) => {
        const r = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && (r.width < 43.5 || r.height < 43.5)
      })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)}`),
  )
}

for (const r of ROUTES) {
  test(`route ${r.path}`, async ({ page }) => {
    const errors = watchErrors(page)
    const res = await page.goto(r.path)
    expect(res?.status(), 'HTTP status').toBe(200)
    const screen = page.getByTestId(r.testid)
    await expect(screen).toBeVisible()
    await expect(screen.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByText('Loading…')).toHaveCount(0)
    await expect(page.getByTestId('tabbar')).toHaveCount(r.tabbar ? 1 : 0)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: join(SHOTS, shotName(r.path)), fullPage: true })
    expect(await smallTargets(page), 'tap targets under 44×44').toEqual([])
    expect(errors, 'console and page errors').toEqual([])
  })
}

test('unknown paths show the 404 page', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/no/such/page')
  await expect(page.getByTestId('screen-not-found')).toBeVisible()
  expect(errors).toEqual([])
})

test('the tab bar has Library, History, Train (in the middle), Discover and Friends, and back works', async ({ page }) => {
  const errors = watchErrors(page)
  // No Home screen: "/" opens Train, for everyone.
  await page.goto('/')
  await expect(page).toHaveURL('/train')
  await expect(page.getByTestId('screen-train')).toBeVisible()
  const tabbar = page.getByRole('navigation', { name: 'Main' })
  await expect(tabbar.getByRole('link')).toHaveText(['Library', 'History', 'Practice', 'Discover', 'Friends'])
  await tabbar.getByRole('link', { name: 'Discover' }).click()
  await expect(page).toHaveURL('/discover')
  await expect(page.getByTestId('library-list')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Discover' })).toBeAttached()
  await tabbar.getByRole('link', { name: 'Friends' }).click()
  await expect(page).toHaveURL('/friends')
  await expect(page.getByTestId('screen-map')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Friends' })).toBeAttached()
  await tabbar.getByRole('link', { name: 'Practice' }).click()
  await expect(page.getByTestId('screen-train')).toBeVisible()
  await tabbar.getByRole('link', { name: 'Library' }).click()
  await expect(page).toHaveURL('/library')
  await expect(tabbar.getByRole('link', { name: 'Library' })).toHaveAttribute('aria-current', 'page')
  await tabbar.getByRole('link', { name: 'History' }).click()
  await expect(page).toHaveURL('/ranks')
  await expect(page.getByTestId('screen-ranks-me')).toBeVisible()
  await expect(tabbar.getByRole('link', { name: 'History' })).toHaveAttribute('aria-current', 'page')
  await tabbar.getByRole('link', { name: 'Practice' }).click()
  await expect(page.getByTestId('screen-train')).toBeVisible()
  await tabbar.getByRole('link', { name: 'Friends' }).click()
  await expect(page.getByTestId('screen-map')).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('screen-train')).toBeVisible()
  await expect(tabbar.getByRole('link', { name: 'Practice' })).toHaveAttribute('aria-current', 'page')
  expect(errors).toEqual([])
})

test('your home on the map takes you inside your studio', async ({ page }) => {
  await page.goto('/friends')
  await page.getByTestId('map-nodes').getByRole('button', { name: /^You, your home/ }).focus()
  await page.keyboard.press('Enter')
  await page.getByTestId('map-card').getByRole('button', { name: 'Go inside' }).click()
  await expect(page).toHaveURL('/s/u_me')
  await expect(page.getByRole('heading', { level: 1, name: 'Your studio' })).toBeVisible()
})

test('landscape on a phone: the tab bar is a rail on the left and covers nothing', async ({ page }) => {
  await page.setViewportSize({ width: 860, height: 390 })
  for (const path of ['/train', '/friends', '/settings']) {
    await page.goto(path)
    const bar = await page.getByTestId('tabbar').boundingBox()
    const main = await page.locator('main').first().boundingBox()
    expect(bar!.height, path).toBeGreaterThan(300)
    expect(bar!.width, path).toBeLessThan(120)
    expect(main!.x, path).toBeGreaterThanOrEqual(bar!.x + bar!.width - 1)
  }
})
