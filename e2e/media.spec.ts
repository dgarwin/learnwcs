// The practice track on /dev/media plays and stops at a chosen tempo, with no
// console errors. (The video and song embeds went with videos and songs.)
// Nothing leaves the machine: any outside request is stubbed or refused.
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

/** Nothing leaves the machine. */
async function offline(page: Page) {
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort())
}

test('the practice track plays and stops at a chosen tempo (80–120 BPM)', async ({ page }) => {
  const errors = watchErrors(page)
  await offline(page)
  await page.goto('/dev/media')
  const track = page.getByTestId('practice-track')
  await track.scrollIntoViewIfNeeded()
  const slider = track.getByRole('slider')
  await expect(slider).toHaveAttribute('min', '80')
  await expect(slider).toHaveAttribute('max', '120')
  await expect(track).toContainText('92 BPM')
  await slider.fill('110')
  await expect(track).toContainText('110 BPM')

  await track.getByRole('button', { name: 'Play' }).click()
  await expect(track.getByRole('button', { name: 'Stop' })).toBeVisible()
  // The groove engine is running: its beat listener moves the marker.
  await expect.poll(async () => Number(await track.locator('.practice-beat').getAttribute('data-beat')), { timeout: 5000 }).toBeGreaterThan(0)
  await slider.fill('80')
  await expect(track).toContainText('80 BPM')
  await track.getByRole('button', { name: 'Stop' }).click()
  await expect(track.getByRole('button', { name: 'Play' })).toBeVisible()
  expect(errors).toEqual([])
})
