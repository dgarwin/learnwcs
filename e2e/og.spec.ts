// WS-OG: a shared /u/ or /e/ link goes through the og service (Hosting
// rewrites it there) and must still boot the app. Here the og service runs in
// this process on the SEED world, and page.route hands it the requests that
// Hosting would send it; it fetches the shell (index.html) from the preview
// build, as it fetches it from Hosting in production.
import { expect, test, type Page, type Route } from '@playwright/test'
import { createApp } from '../services/og/src/app.ts'
import { memoryStore } from '../services/og/src/store.ts'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

async function viaOg(page: Page, origin: string) {
  const og = createApp({
    store: memoryStore(),
    origin,
    log: () => {},
    shell: async () => (await fetch(`${origin}/`)).text(),
  })
  const handle = async (route: Route) => {
    const url = new URL(route.request().url())
    const res = await og.request(url.pathname + url.search, { headers: route.request().headers() })
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) })
  }
  // Only navigations to /u and /e documents, and every /img request: the same paths Hosting rewrites.
  await page.route(/\/(u|e)\/[^?]*$/, (route) => (route.request().resourceType() === 'document' ? handle(route) : route.continue()))
  await page.route(/\/img\//, handle)
}

test.describe('og link pages', () => {
  test('/u/maya carries the og tags and lands in the app', async ({ page, baseURL }) => {
    const errors = watchErrors(page)
    await viaOg(page, baseURL!)
    const res = await page.goto('/u/maya')
    expect(res?.status()).toBe(200)
    await expect(page.getByTestId('screen-landing')).toBeVisible()
    await expect(page).toHaveTitle('Maya (@maya) on WCS Trainer')
    const og = (p: string) => page.locator(`meta[property="${p}"]`).getAttribute('content')
    expect(await og('og:title')).toBe('Maya (@maya) on WCS Trainer')
    expect(await og('og:description')).toContain('Stretch it out!')
    const image = (await og('og:image'))!
    expect(image).toContain('/img/card/maya.png?size=link')
    // The og:image loads as a 1200×630 picture.
    const dims = await page.evaluate(async (src) => {
      const img = new Image()
      img.src = src
      await img.decode()
      return [img.naturalWidth, img.naturalHeight]
    }, image)
    expect(dims).toEqual([1200, 630])
    expect(errors).toEqual([])
  })

  test('an /e/code/… app route still gets the app shell', async ({ page, baseURL }) => {
    const errors = watchErrors(page)
    await viaOg(page, baseURL!)
    const res = await page.goto('/e/code/BOPNIGHT')
    expect(res?.status()).toBe(200)
    await expect(page.locator('#root')).not.toBeEmpty()
    expect(await page.locator('meta[property="og:title"]').getAttribute('content')).toBe('WCS Trainer')
    expect(errors).toEqual([])
  })
})
