// "I shouldn't need to scroll": the main screens fit a phone screen.
import { expect, test } from '@playwright/test'

const PHONES = [
  { name: 'small Android', width: 360, height: 640 },
  { name: 'iPhone 13 in Safari', width: 390, height: 664 },
  { name: 'Pixel in Chrome', width: 412, height: 760 },
]

for (const phone of PHONES) {
  test(`Your studio fits without scrolling on a ${phone.name} (${phone.width}×${phone.height})`, async ({ page }) => {
    await page.setViewportSize({ width: phone.width, height: phone.height })
    await page.goto('/s/u_me')
    await expect(page.getByTestId('studio-room')).toBeVisible()
    await page.waitForTimeout(300)
    const { scroll, view } = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, view: window.innerHeight }))
    console.log(`${phone.name}: content ${scroll} / screen ${view}`)
    expect(scroll).toBeLessThanOrEqual(view)
  })
}

for (const phone of PHONES) {
  test(`"What are you here for?" fits on a ${phone.name}`, async ({ page }) => {
    await page.setViewportSize({ width: phone.width, height: phone.height })
    await page.goto('/start/learn')
    await expect(page.getByTestId('learn-yes')).toBeVisible()
    await page.waitForTimeout(300)
    const { scroll, view } = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, view: window.innerHeight }))
    expect(scroll).toBeLessThanOrEqual(view)
  })

  test(`"Pick your move" fits on a ${phone.name}`, async ({ page }) => {
    await page.setViewportSize({ width: phone.width, height: phone.height })
    await page.goto('/start/move')
    await expect(page.getByTestId('move-carlton')).toBeVisible()
    await page.waitForTimeout(300)
    const { scroll, view } = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, view: window.innerHeight }))
    expect(scroll).toBeLessThanOrEqual(view)
  })
}
