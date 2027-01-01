// Gate 1, PWA: the manifest and icons, the service worker, offline, the update
// flow, the install card, and no notification prompt on load. Runs against the
// production build that playwright.config.ts serves with `vite preview`; the
// update test builds and serves its own copy so it can rebuild underneath it.
import { expect, test, type Page } from '@playwright/test'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ROUTES } from './routes.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const WEB = join(ROOT, 'apps/web')
const VITE = join(ROOT, 'node_modules/vite/bin/vite.js')

/** Width and height from a PNG's IHDR chunk. */
function pngSize(buf: Buffer) {
  expect(buf.subarray(1, 4).toString('latin1'), 'PNG signature').toBe('PNG')
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

/** Waits until the service worker is active and, after a reload, controls the page. */
async function controlled(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
}

test.describe('manifest and icons', () => {
  test('the manifest is linked and has 192, 512 and maskable icons that load at the right size', async ({ page, request }) => {
    await page.goto('/')
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    expect(href).toBeTruthy()
    const res = await request.get(href!)
    expect(res.status()).toBe(200)
    const manifest = (await res.json()) as {
      name: string
      short_name: string
      start_url: string
      scope: string
      display: string
      theme_color: string
      background_color: string
      icons: { src: string; sizes: string; type: string; purpose?: string }[]
    }
    expect(manifest).toMatchObject({
      name: 'Train WCS',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: '#0b0b0d',
      background_color: '#0b0b0d',
    })
    expect(manifest.short_name.length).toBeGreaterThan(0)

    const want = [
      { size: 192, purpose: 'any' },
      { size: 512, purpose: 'any' },
      { size: 512, purpose: 'maskable' },
    ]
    for (const w of want) {
      const icon = manifest.icons.find((i) => i.sizes === `${w.size}x${w.size}` && (i.purpose ?? 'any').split(' ').includes(w.purpose))
      expect(icon, `${w.size} ${w.purpose} icon`).toBeTruthy()
      const img = await request.get(new URL(icon!.src, new URL(href!, page.url())).href)
      expect(img.status(), icon!.src).toBe(200)
      expect(img.headers()['content-type']).toContain('image/png')
      expect(pngSize(await img.body()), icon!.src).toEqual({ width: w.size, height: w.size })
    }

    const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
    const appleRes = await request.get(apple!)
    expect(appleRes.status()).toBe(200)
    expect(pngSize(await appleRes.body())).toEqual({ width: 180, height: 180 })
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes')
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0b0b0d')
  })
})

test.describe('service worker and offline', () => {
  test('the service worker registers and controls the page after a reload', async ({ page }) => {
    await page.goto('/')
    await controlled(page)
    const sw = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      return { scope: reg?.scope, script: navigator.serviceWorker.controller?.scriptURL }
    })
    expect(sw.scope).toBe(new URL('/', page.url()).href)
    expect(sw.script).toBe(new URL('/sw.js', page.url()).href)
  })

  test('offline: the app shell loads from cache, and unknown pages show the offline page', async ({ page, context }) => {
    await page.goto('/')
    await expect(page.getByTestId('screen-train')).toBeVisible()
    await controlled(page)
    await context.setOffline(true)

    await page.reload()
    await expect(page.getByTestId('screen-train')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-build', /.+/)

    await page.goto('/ranks')
    await expect(page.getByTestId('screen-ranks-me')).toBeVisible()
    await page.goto('/start/visit?from=maya')
    await expect(page.getByTestId('screen-start-visit')).toBeVisible()

    // Not an app route and not precached: the pixel offline page.
    await page.goto('/og/u/maya')
    await expect(page.getByTestId('offline-page')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re offline')
    await page.goto('/no/such/page')
    await expect(page.getByTestId('offline-page')).toBeVisible()

    // Back online, the same unknown path reaches the app's own 404.
    await context.setOffline(false)
    await page.goto('/no/such/page')
    await expect(page.getByTestId('screen-not-found')).toBeVisible()
  })
})

/**
 * Asks the browser to look for a new worker now. Right after a rebuild, the
 * first look can fail ("ServiceWorker script evaluation failed") while the
 * server settles on the new files, so it tries a few times.
 */
async function checkForUpdate(page: Page) {
  for (let i = 0; ; i++) {
    try {
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update())
      return
    } catch (e) {
      if (i >= 4) throw e
      await page.waitForTimeout(1000)
    }
  }
}

test.describe('update flow', () => {
  // One build directory: the tests take turns.
  test.describe.configure({ mode: 'serial' })
  const PORT = 4183
  const DIST = join(ROOT, 'e2e/test-results/pwa-update-dist')
  let server: ChildProcess | undefined
  // A separate build directory and preview server, so rebuilding doesn't touch
  // the build the other specs use. --bypass-lock: Vite allows one preview per
  // project by default, and the main one is already running.

  function build(id: string) {
    const r = spawnSync(process.execPath, [VITE, 'build', '--outDir', DIST, '--emptyOutDir', '--logLevel', 'error', '--bypass-lock'], {
      cwd: WEB,
      env: { ...process.env, VITE_BUILD_ID: id },
      encoding: 'utf8',
    })
    expect(r.status, `build ${id}: ${r.stderr}`).toBe(0)
  }

  test.beforeAll(async () => {
    test.setTimeout(120_000)
    rmSync(DIST, { recursive: true, force: true })
    mkdirSync(DIST, { recursive: true })
    build('build-A')
    server = spawn(process.execPath, [VITE, 'preview', '--outDir', DIST, '--port', String(PORT), '--strictPort', '--bypass-lock'], {
      cwd: WEB,
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    let stderr = ''
    server.stderr?.on('data', (d: Buffer) => (stderr += d.toString()))
    const until = Date.now() + 30_000
    for (;;) {
      try {
        if ((await fetch(`http://localhost:${PORT}/`)).ok) break
      } catch {
        // not up yet
      }
      if (Date.now() > until) throw new Error(`preview server did not start: ${stderr}`)
      await new Promise((r) => setTimeout(r, 200))
    }
  })

  test.afterAll(() => {
    server?.kill()
  })

  test('a new build shows "Update available", and tapping it reloads into the new version', async ({ page }) => {
    test.setTimeout(120_000)
    const base = `http://localhost:${PORT}`
    await page.goto(`${base}/`)
    await expect(page.locator('html')).toHaveAttribute('data-build', 'build-A')
    await controlled(page)
    await expect(page.getByTestId('update-toast')).toHaveCount(0)

    // Deploy version B into the directory being served.
    build('build-B')
    await checkForUpdate(page)

    const toast = page.getByTestId('update-toast')
    await expect(toast).toBeVisible({ timeout: 30_000 })
    await expect(toast).toContainText('Update available')
    // Still on A until the user taps.
    await expect(page.locator('html')).toHaveAttribute('data-build', 'build-A')
    await toast.getByRole('button').click()
    await expect(page.locator('html')).toHaveAttribute('data-build', 'build-B', { timeout: 30_000 })
    await expect(page.locator('meta[name="build-id"]')).toHaveAttribute('content', 'build-B')
    await expect(page.getByTestId('screen-train')).toBeVisible()
    await expect(page.getByTestId('update-toast')).toHaveCount(0)
  })

  test('in a browser with two tabs, or a tab opened while the update waits, tapping still reloads', async ({ page, context }) => {
    test.setTimeout(150_000)
    const base = `http://localhost:${PORT}`
    build('build-C')
    await page.goto(`${base}/`)
    await expect(page.locator('html')).toHaveAttribute('data-build', 'build-C')
    await controlled(page)
    const other = await context.newPage()
    await other.goto(`${base}/`)
    await expect(other.locator('html')).toHaveAttribute('data-build', 'build-C')

    build('build-D')
    await checkForUpdate(page)
    await expect(page.getByTestId('update-toast')).toBeVisible({ timeout: 30_000 })
    // A tab opened now finds the update already waiting.
    const late = await context.newPage()
    await late.goto(`${base}/ranks`)
    await expect(late.locator('html')).toHaveAttribute('data-build', 'build-C')
    await expect(late.getByTestId('update-toast')).toBeVisible({ timeout: 30_000 })
    await late.getByTestId('update-toast').getByRole('button').click()
    await expect(late.locator('html')).toHaveAttribute('data-build', 'build-D', { timeout: 15_000 })
    // The first tab, whose update another tab applied: still on C with the toast, or already moved.
    if ((await page.getByTestId('update-toast').count()) > 0) await page.getByTestId('update-toast').getByRole('button').click({ timeout: 5000 })
    await expect(page.locator('html')).toHaveAttribute('data-build', 'build-D', { timeout: 15_000 })
  })

  test('a page the worker didn’t control at load (a first visit, or a hard refresh) reloads on the tap too', async ({ page }) => {
    test.setTimeout(150_000)
    const base = `http://localhost:${PORT}`
    build('build-E')
    // A fresh context: no worker yet, so this page starts uncontrolled (as after Ctrl+Shift+R).
    await page.goto(`${base}/`)
    await expect(page.locator('html')).toHaveAttribute('data-build', 'build-E')
    await page.evaluate(async () => { await navigator.serviceWorker.ready })
    build('build-F')
    await checkForUpdate(page)
    const toast = page.getByTestId('update-toast')
    await expect(toast).toBeVisible({ timeout: 30_000 })
    await toast.getByRole('button').click()
    await expect(page.locator('html')).toHaveAttribute('data-build', 'build-F', { timeout: 15_000 })
  })
})

test.describe('install card', () => {
  /** A stand-in for Chrome's beforeinstallprompt, which headless Chromium doesn't fire on its own. */
  async function offerInstall(page: Page, outcome: 'accepted' | 'dismissed' = 'dismissed') {
    await page.evaluate((outcome) => {
      const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & Record<string, unknown>
      e.prompt = async () => {
        ;(window as unknown as { __prompted: number }).__prompted = 1
      }
      e.userChoice = Promise.resolve({ outcome })
      window.dispatchEvent(e)
    }, outcome)
  }

  test('not on a first visit', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('screen-train')).toBeVisible()
    await offerInstall(page)
    await expect(page.getByTestId('install-card')).toHaveCount(0)
  })

  test('on a later visit it shows on Train, never in onboarding, and a dismissal is remembered', async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('8bit.visits')) localStorage.setItem('8bit.visits', '1')
    })
    await page.goto('/start')
    await expect(page.getByTestId('screen-start-dancer')).toBeVisible()
    await offerInstall(page)
    await expect(page.getByTestId('install-card')).toHaveCount(0)

    await page.goto('/train')
    await expect(page.getByTestId('screen-train')).toBeVisible()
    await offerInstall(page)
    const card = page.getByTestId('install-card')
    await expect(card).toBeVisible()
    await expect(card).toContainText('Add Train WCS to your home screen')
    // It sits above the tab bar, not over it.
    const cardBox = (await card.boundingBox())!
    const barBox = (await page.getByTestId('tabbar').boundingBox())!
    expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(barBox.y)

    await card.getByRole('button', { name: 'Add' }).click()
    expect(await page.evaluate(() => (window as unknown as { __prompted?: number }).__prompted)).toBe(1)
    // The user said no to the browser prompt: that counts as a dismissal.
    await expect(card).toHaveCount(0)

    await page.reload()
    await expect(page.getByTestId('screen-train')).toBeVisible()
    await offerInstall(page)
    await expect(page.getByTestId('install-card')).toHaveCount(0)
  })

  test('"Not now" hides it for good', async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('8bit.visits')) localStorage.setItem('8bit.visits', '1')
    })
    await page.goto('/train')
    await offerInstall(page)
    await page.getByTestId('install-card').getByRole('button', { name: 'Not now' }).click()
    await expect(page.getByTestId('install-card')).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('8bit.install.dismissed'))).toBe('1')
  })

  test('iOS Safari gets Share → Add to Home Screen instructions', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
    const page = await context.newPage()
    await page.addInitScript(() => localStorage.setItem('8bit.visits', '3'))
    await page.goto('/train')
    const card = page.getByTestId('install-card')
    await expect(card).toBeVisible()
    await expect(card).toHaveAttribute('data-mode', 'ios')
    await expect(card).toContainText('Share')
    await expect(card).toContainText('Add to Home Screen')
    await card.getByRole('button', { name: 'Got it' }).click()
    await expect(card).toHaveCount(0)
    await context.close()
  })
})

test('notification permission is never requested on page load', async ({ page }) => {
  // Every route, each to network quiet (the map's warm-up fetches once the page settles): more than the default 30 s on a busy runner.
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    const w = window as unknown as { __asked: number }
    w.__asked = 0
    if ('Notification' in window) {
      Notification.requestPermission = (() => {
        w.__asked += 1
        return Promise.resolve('default' as NotificationPermission)
      }) as typeof Notification.requestPermission
    }
  })
  for (const r of ROUTES) {
    await page.goto(r.path)
    await expect(page.getByTestId(r.testid)).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(await page.evaluate(() => (window as unknown as { __asked: number }).__asked), r.path).toBe(0)
  }
})
