// WS-REMIND, S25 Reminders at 390×844: the settings save, email and text are
// shown as coming later, axe finds nothing serious, every tap target is at
// least 44×44, and there are no console errors. Saves the screenshot for the
// side-by-side review. Run on its own port with PW_PORT (e.g. 4325).
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SHOTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'screens', 'reminders')
mkdirSync(SHOTS, { recursive: true })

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
    [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"], [role="switch"]')]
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

test('S25 Reminders: settings, accessibility, screenshot', async ({ page }) => {
  const errors = watchErrors(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/settings/reminders')
  const screen = page.getByTestId('screen-reminders')
  await expect(screen).toBeVisible()
  await expect(screen.getByRole('heading', { level: 1, name: 'Reminders' })).toBeVisible()

  const push = page.getByRole('switch', { name: 'Push notifications' })
  await expect(push).toHaveAttribute('aria-checked', 'true')
  for (const name of ['Email', 'Text message']) {
    await expect(page.getByRole('switch', { name })).toBeDisabled()
  }
  await expect(page.getByText('Coming later')).toHaveCount(2)
  await expect(page.getByText(/never at a missed day/)).toBeVisible()
  await expect(page.getByText(/We back off if you’re busy/)).toBeVisible()
  await expect(page.getByText(/Nothing new, no nudge/)).toBeVisible()

  // The seed's choice: Mon, Wed, Thu, Sat at 18:30 in New York.
  const days = page.getByTestId('reminder-days')
  await expect(days.getByRole('button', { name: 'Monday' })).toHaveAttribute('aria-pressed', 'true')
  await expect(days.getByRole('button', { name: 'Tuesday' })).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByLabel('Time', { exact: true })).toHaveValue('18:30')
  await expect(page.getByLabel('Time zone', { exact: true })).toHaveValue('America/New_York')

  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(SHOTS, 'S25-reminders.png'), fullPage: true })

  expect(await axe(page), 'axe serious/critical').toEqual([])
  expect(await smallTargets(page), 'tap targets under 44×44').toEqual([])

  // Change days, time and zone: each saves.
  await days.getByRole('button', { name: 'Tuesday' }).click()
  await expect(days.getByRole('button', { name: 'Tuesday' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('reminders-saved')).toHaveText('Saved')
  await page.getByLabel('Time', { exact: true }).fill('07:15')
  await expect(page.getByLabel('Time', { exact: true })).toHaveValue('07:15')
  await page.getByLabel('Time zone', { exact: true }).selectOption('Europe/Berlin')
  await expect(page.getByLabel('Time zone', { exact: true })).toHaveValue('Europe/Berlin')
  await expect(page.getByTestId('reminders-saved')).toHaveText('Saved')

  // The device's zone is one tap away.
  const device = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)
  await page.getByRole('button', { name: /Use this phone’s time zone/ }).click()
  await expect(page.getByLabel('Time zone', { exact: true })).toHaveValue(device)

  // Push off, then on: this build has no Firebase config, so it explains and stays off, never prompting.
  await push.click()
  await expect(push).toHaveAttribute('aria-checked', 'false')
  await push.click()
  await expect(page.getByTestId('push-note')).toBeVisible()
  await expect(push).toHaveAttribute('aria-checked', 'false')

  // Survives leaving and coming back (same session).
  await page.getByRole('link', { name: 'Back' }).click()
  await expect(page.getByTestId('screen-settings')).toBeVisible()
  await page.getByTestId('screen-settings').getByRole('link', { name: /^Reminders/ }).click()
  await expect(page.getByLabel('Time', { exact: true })).toHaveValue('07:15')
  await expect(days.getByRole('button', { name: 'Tuesday' })).toHaveAttribute('aria-pressed', 'true')

  expect(await axe(page), 'axe after changes').toEqual([])
  expect(errors, 'console and page errors').toEqual([])
})
