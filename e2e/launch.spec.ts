// WS-LAUNCH: Settings, Blocked, Privacy, Terms, Delete my account and the
// moderators' /admin/reports at 390×844 on the fake data: blocking from a
// studio and from Find others hides the person, unblocking in Settings brings
// them back, the legal pages are linked from the save step and Settings,
// deleting an account, and the report review list. Every screen: axe finds
// nothing serious, tap targets are at least 44×44 (links inside a sentence
// aside), and there are no console errors. Screenshots go to docs/screens/launch/.
// Run on its own port with PW_PORT (e.g. PW_PORT=4591 npx playwright test e2e/launch.spec.ts).
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SEED } from '@8bit/shared'

const SHOTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'screens', 'launch')
mkdirSync(SHOTS, { recursive: true })

const BOP = SEED.events.ev_bop
const VENUE = { latitude: BOP.geo.lat, longitude: BOP.geo.lng }

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

/** Buttons, fields and links that are smaller than 44×44, except a link inside a sentence. */
async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"], [role="switch"]')]
      .filter((el) => !(el.tagName === 'A' && el.closest('p, li > p, dd')))
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && (r.width < 43.5 || r.height < 43.5)
      })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}"`),
  )
}

async function axe(page: Page) {
  const res = await new AxeBuilder({ page }).exclude('iframe').analyze()
  return res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`)
}

/** The fake data lives in the page: move inside the app without reloading it. */
async function go(page: Page, path: string) {
  await page.evaluate((p) => {
    window.history.pushState({ idx: (window.history.state?.idx ?? 0) + 1 }, '', p)
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
  }, path)
}

async function check(page: Page, errors: string[], shot?: string) {
  await expect(page.getByText('Loading…')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  expect(await axe(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(errors).toEqual([])
  if (shot) {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: join(SHOTS, shot), fullPage: true })
  }
}

test.use({ serviceWorkers: 'block' })

test.beforeEach(async ({ context, page }) => {
  await context.clock.setFixedTime(new Date(SEED.now))
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(VENUE)
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('Settings lists reminders, blocked, privacy, terms and delete', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/s/u_me')
  await page.getByTestId('app-menu').click()
  await page.getByTestId('app-menu-list').getByRole('link', { name: 'Settings' }).click()
  const screen = page.getByTestId('screen-settings')
  await expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  for (const name of ['Reminders', 'Blocked', 'Privacy', 'Terms', 'Delete my account']) {
    await expect(screen.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible()
  }
  await expect(screen.getByRole('switch', { name: 'Share my practice history with friends' })).toHaveAttribute('aria-checked', 'false')
  await check(page, errors, 'settings.png')
})

test('Connect an AI: make a key, see how to add it to Claude, revoke it', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/s/u_me')
  await go(page, '/settings')
  await page.getByTestId('settings-ai').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Connect an AI' })).toBeVisible()
  await check(page, errors)
  await page.getByTestId('ai-make-key').click()
  await expect(page.getByTestId('ai-key')).toHaveText(/^wcs_/)
  await expect(page.getByTestId('ai-url-key')).toContainText('/api/mcp?key=wcs_')
  await check(page, errors, 'connect-ai.png')
  await page.getByTestId('ai-done').click()
  await page.getByTestId('ai-revoke').click()
  await page.getByTestId('confirm-ok').click()
  await expect(page.getByTestId('ai-keys')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('block from a studio: hidden, listed in Settings, unblock brings them back', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/s/u_maya')
  await expect(page.getByTestId('screen-studio')).toBeVisible()
  await page.getByRole('button', { name: 'Block Maya' }).click()
  const sheet = page.getByRole('alertdialog', { name: 'Block Maya?' })
  await expect(sheet).toContainText('They aren’t told')
  await check(page, errors, 'block-sheet.png')
  await page.getByTestId('block-confirm').click()

  // Her studio is hidden at once.
  await expect(page.getByTestId('studio-blocked')).toBeVisible()
  await check(page, errors, 'studio-hidden.png')

  await page.getByRole('link', { name: 'Manage blocked people' }).click()
  await expect(page.getByTestId('screen-blocked')).toBeVisible()
  await expect(page.getByTestId('blocked-maya')).toBeVisible()
  await check(page, errors, 'blocked.png')
  await page.getByRole('button', { name: 'Unblock Maya' }).click()
  await expect(page.getByTestId('blocked-empty')).toBeVisible()
  await check(page, errors, 'blocked-empty.png')

  await go(page, '/s/u_maya')
  await expect(page.getByTestId('studio-blocked')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Block Maya' })).toBeVisible()
  expect(errors).toEqual([])
})

test('block from Find others: they leave the nearby list', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/find')
  await page.getByRole('switch', { name: 'Share my studio nearby' }).click()
  await expect(page.getByTestId('nearby-sam')).toBeVisible()
  await page.getByTestId('nearby-sam').getByRole('button', { name: 'Block Sam' }).click()
  await page.getByTestId('block-confirm').click()
  await expect(page.getByTestId('nearby-sam')).toHaveCount(0)
  await expect(page.getByTestId('nearby-priya')).toBeVisible()
  await check(page, errors, 'find-after-block.png')

  await go(page, '/settings/blocked')
  await expect(page.getByTestId('blocked-sam')).toBeVisible()
  expect(errors).toEqual([])
})

test('privacy and terms: linked from the save step and Settings, attribution shown', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/start/save')
  const legal = page.getByTestId('save-legal')
  await legal.getByRole('link', { name: 'Privacy' }).click()
  const privacy = page.getByTestId('screen-privacy')
  await expect(privacy.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByTestId('legal-attribution')).toBeVisible()
  for (const words of ['exact', '3 hours', 'Delete my account']) await expect(privacy).toContainText(words)
  await check(page, errors, 'privacy.png')

  await page.getByRole('link', { name: 'Back' }).click()
  await expect(page.getByTestId('screen-start-save')).toBeVisible()
  await page.getByTestId('save-legal').getByRole('link', { name: 'Terms' }).click()
  await expect(page.getByTestId('screen-terms')).toBeVisible()
  await expect(page.getByTestId('legal-attribution')).toBeVisible()
  await check(page, errors, 'terms.png')

  await go(page, '/settings')
  await page.getByTestId('screen-settings').getByRole('link', { name: /^Privacy/ }).click()
  await expect(page.getByTestId('screen-privacy')).toBeVisible()
  expect(errors).toEqual([])
})

test('delete my account asks once, then removes everything', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/settings')
  await page.getByRole('link', { name: /^Delete my account/ }).click()
  await expect(page.getByTestId('screen-delete-account')).toBeVisible()
  await check(page, errors, 'delete.png')
  await page.getByTestId('delete-start').click()
  await expect(page.getByRole('alertdialog', { name: 'Delete everything?' })).toBeVisible()
  await check(page, errors, 'delete-sheet.png')
  await page.getByTestId('delete-confirm').click()
  await expect(page.getByTestId('deleted')).toBeVisible()
  await check(page, errors, 'deleted.png')
})

test('admin reports: only for moderators; dismiss and hide', async ({ page, context }) => {
  const errors = watchErrors(page)
  // Not a moderator: a calm note, nothing listed.
  await page.goto('/admin/reports')
  await expect(page.getByTestId('admin-only')).toBeVisible()
  await expect(page.getByTestId('report-list')).toHaveCount(0)
  await check(page, errors, 'admin-forbidden.png')

  // A moderator (the fake's admin claim), with two reports sent from item pages.
  await context.addInitScript(() => localStorage.setItem('8bit.fakeAdmin', '1'))
  await page.goto('/admin/reports')
  await expect(page.getByTestId('admin-empty')).toBeVisible()
  for (const id of ['it_rio_anchor', 'it_rio_sugar']) {
    await go(page, `/c/${id}`)
    await page.getByRole('button', { name: 'Report' }).click()
    await page.getByRole('button', { name: 'Send report' }).click()
    await expect(page.getByText('Thanks for telling us')).toBeVisible()
  }
  await go(page, '/admin/reports')
  const list = page.getByTestId('admin-list')
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await check(page, errors, 'admin-reports.png')

  await page.getByRole('button', { name: 'Hide it: drill: Anchor triple, 8 counts' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await page.getByRole('button', { name: 'Dismiss: drill: Sugar push stretch' }).click()
  await expect(page.getByTestId('admin-empty')).toBeVisible()

  // The hidden drill is gone; the dismissed one stays.
  await go(page, '/c/it_rio_anchor')
  await expect(page.getByText('Anchor triple, 8 counts')).toHaveCount(0)
  await go(page, '/c/it_rio_sugar')
  await expect(page.getByRole('heading', { name: 'Sugar push stretch' })).toBeVisible()
  expect(errors).toEqual([])
})
