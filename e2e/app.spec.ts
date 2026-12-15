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

test('the tab bar moves between Home, Map, Train and Ranks, and back works', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/')
  await expect(page.getByTestId('screen-home')).toBeVisible()
  const tabbar = page.getByRole('navigation', { name: 'Main' })
  const steps = [
    ['Map', '/map', 'screen-map'],
    ['Train', '/train', 'screen-train'],
    ['Ranks', '/ranks', 'screen-ranks'],
    ['Home', '/', 'screen-home'],
  ] as const
  for (const [label, path, testid] of steps) {
    await tabbar.getByRole('link', { name: label }).click()
    await expect(page).toHaveURL(path)
    await expect(page.getByTestId(testid)).toBeVisible()
    await expect(tabbar.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page')
  }
  // Back through the history: Ranks, Train, Map, Home.
  for (const [label, path, testid] of [steps[2], steps[1], steps[0]]) {
    await page.goBack()
    await expect(page).toHaveURL(path)
    await expect(page.getByTestId(testid)).toBeVisible()
    await expect(tabbar.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page')
  }
  await page.goBack()
  await expect(page).toHaveURL('/')
  await expect(page.getByTestId('screen-home')).toBeVisible()
  // And forward again.
  await page.goForward()
  await expect(page.getByTestId('screen-map')).toBeVisible()
  expect(errors).toEqual([])
})

test('Home links to the three choices', async ({ page }) => {
  await page.goto('/')
  const choices = page.getByTestId('home-choices').getByRole('link')
  await expect(choices).toHaveCount(3)
  await choices.filter({ hasText: 'Find others' }).click()
  await expect(page.getByTestId('screen-find')).toBeVisible()
  await page.goBack()
  await page.getByTestId('home-choices').getByRole('link', { name: /Enhance your world/ }).click()
  await expect(page).toHaveURL('/s/u_me')
  await expect(page.getByRole('heading', { level: 1, name: 'Your studio' })).toBeVisible()
})
