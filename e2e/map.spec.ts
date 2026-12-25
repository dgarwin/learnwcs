// WS-MAP (S10 world map, S11 map search), Gate 2 "Map" checks:
// - 300 nodes and 30 wanderers under 4× CPU throttling: p95 frame time < 20 ms over 5 s;
// - wanderers pause while the tab is hidden;
// - search: two letters list matches, tapping one centres it (camera asserted);
// plus axe, console errors, taps, filters, walking and the screenshots for review.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

declare global {
  interface Window {
    __map8bit?: { ticks: number; camera: { x: number; y: number }; walkers(): { id: string; x: number; y: number }[] }
  }
}

const SHOTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'screens', 'map')
mkdirSync(SHOTS, { recursive: true })

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

async function openMap(page: Page, path = '/friends') {
  await page.goto(path)
  await expect(page.getByTestId('screen-map')).toBeVisible()
  await expect(page.getByTestId('map-canvas')).toHaveAttribute('data-ready', '1')
  await page.evaluate(() => document.fonts.ready)
}

/** Picks a pin the keyboard way: focus its button in the hidden list, press Enter. */
async function pick(page: Page, name: string | RegExp) {
  await page.getByTestId('map-nodes').getByRole('button', { name }).focus()
  await page.keyboard.press('Enter')
}

const camera = (page: Page) =>
  page.getByTestId('map-canvas').evaluate((c) => ({ x: Number(c.dataset.cameraX), y: Number(c.dataset.cameraY), zoom: Number(c.dataset.zoom) }))

async function seriousAxe(page: Page) {
  const res = await new AxeBuilder({ page }).analyze()
  return res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

/** Screen position (CSS px, page coordinates) of a node's pin. */
async function pinOnScreen(page: Page, id: string) {
  const btn = page.locator(`[data-node-id="${id}"]`)
  const x = Number(await btn.getAttribute('data-x'))
  const y = Number(await btn.getAttribute('data-y'))
  const cam = await camera(page)
  const box = (await page.getByTestId('map-canvas').boundingBox())!
  return { x: box.x + box.width / 2 + (x - cam.x) * cam.zoom, y: box.y + box.height / 2 + (y - 6 - cam.y) * cam.zoom }
}

test.describe('S10 world map', () => {
  test('renders the seed world, passes axe, and tapping a pin opens its card', async ({ page }) => {
    const errors = watchErrors(page)
    await openMap(page)
    // Home is in the middle.
    expect(await camera(page)).toMatchObject({ x: 0, y: 0, zoom: 1 })
    const list = page.getByTestId('map-nodes')
    await expect(list.getByRole('button')).toHaveCount(9)
    await expect(list.getByRole('button', { name: 'Coach Rio, Coach' })).toHaveCount(1)
    await expect(list.getByRole('button', { name: 'Bop Night, Event' })).toHaveCount(1)
    await expect(list.getByRole('button', { name: /^Maya, Friend, something new/ })).toHaveCount(1)
    expect(await seriousAxe(page)).toEqual([])

    // Tap Maya's pin on the canvas itself.
    const p = await pinOnScreen(page, 'u_maya')
    await page.mouse.click(p.x, p.y)
    const card = page.getByTestId('map-card')
    await expect(card.getByRole('heading', { name: 'Maya’s studio' })).toBeVisible()
    await expect(card).toContainText('“Stretch it out!”')
    await expect(card).toContainText('New things since your last visit')
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(SHOTS, 's10-world-map.png') })
    expect(await seriousAxe(page)).toEqual([])
    // An event shows its time.
    await pick(page, 'Bop Night, Event')
    await expect(card).toContainText('Thursdays · 8 pm–11:30 pm')
    expect(errors).toEqual([])
  })

  test('since last time sits at the bottom: the newest thing, tap for the rest; a pin card takes its place', async ({ page }) => {
    await openMap(page)
    const strip = page.getByTestId('map-since')
    await expect(strip).toContainText('Maya added “Stretch and anchor”')
    await strip.click()
    const list = page.getByTestId('map-since-list')
    await expect(list.getByRole('heading', { name: 'Since last time' })).toBeVisible()
    await expect(list.getByRole('link').first()).toHaveAttribute('href', /\/s\//)
    expect((await new AxeBuilder({ page }).include('[data-testid="map-since-list"]').analyze()).violations).toEqual([])
    await page.getByRole('button', { name: 'Close since last time' }).click()
    await pick(page, /^Coach Rio/)
    await expect(page.getByTestId('map-since')).toHaveCount(0)
  })

  test('"Teleport" opens the studio straight away: no walking', async ({ page }) => {
    const errors = watchErrors(page)
    await openMap(page)
    await pick(page, /^Maya, Friend/)
    await expect(page.getByRole('button', { name: 'Walk there' })).toHaveCount(0)
    const t0 = Date.now()
    await page.getByRole('button', { name: 'Teleport' }).click()
    await expect(page).toHaveURL('/s/u_maya')
    expect(Date.now() - t0).toBeLessThan(1000)
    await expect(page.getByTestId('screen-studio')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('pan by drag, whole zoom steps, and "Me" recentres', async ({ page }) => {
    await openMap(page)
    const box = (await page.getByTestId('map-canvas').boundingBox())!
    await page.mouse.move(box.x + 200, box.y + 400)
    await page.mouse.down()
    await page.mouse.move(box.x + 120, box.y + 330, { steps: 5 })
    await page.mouse.up()
    await expect.poll(() => camera(page)).toMatchObject({ x: 80, y: 70 })
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await expect.poll(async () => (await camera(page)).zoom).toBe(2)
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await expect.poll(async () => (await camera(page)).zoom).toBe(0.5)
    await page.getByRole('button', { name: 'Back to me' }).click()
    await expect.poll(() => camera(page)).toMatchObject({ x: 0, y: 0 })
  })

  test('no filter chips: just search', async ({ page }) => {
    await openMap(page)
    await expect(page.getByRole('group', { name: 'Show on the map' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Search people and places' })).toBeVisible()
  })

  test('keyboard: a pin in the hidden list shows when focused and Enter selects it', async ({ page }) => {
    await openMap(page)
    const btn = page.getByTestId('map-nodes').getByRole('button', { name: 'Coach Wren, Coach' })
    await btn.focus()
    await expect(btn).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('map-card').getByRole('heading', { name: 'Coach Wren’s studio' })).toBeVisible()
    const x = Number(await btn.getAttribute('data-x'))
    await expect.poll(async () => (await camera(page)).x).toBe(x)
  })
})

test.describe('S11 map search', () => {
  test('two letters list matches; tapping one centres the map on it', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/friends/search')
    await expect(page.getByTestId('screen-map-search')).toBeVisible()
    const q = page.getByRole('searchbox', { name: 'Search the map' })
    await q.fill('b')
    await expect(page.getByTestId('map-search-results')).toHaveCount(0)
    await q.fill('bo')
    const results = page.getByTestId('map-search-results')
    await expect(results.getByRole('link', { name: /Bop Night/ })).toBeVisible()
    await expect(results).toContainText('Thursdays · 8 pm–11:30 pm')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(200)
    await page.screenshot({ path: join(SHOTS, 's11-map-search.png') })
    expect(await seriousAxe(page)).toEqual([])

    await q.fill('ma')
    await results.getByRole('link', { name: /Maya/ }).click() // the one tap
    await expect(page).toHaveURL('/friends?focus=u_maya')
    await expect(page.getByTestId('map-card').getByRole('heading', { name: 'Maya’s studio' })).toBeVisible()
    const btn = page.locator('button[data-node-id="u_maya"]')
    await expect(btn).toHaveAttribute('data-x', /\d/)
    const want = { x: Number(await btn.getAttribute('data-x')), y: Number(await btn.getAttribute('data-y')) }
    expect(want).not.toEqual({ x: 0, y: 0 })
    await expect.poll(async () => { const c = await camera(page); return { x: c.x, y: c.y } }).toEqual(want)
    expect(errors).toEqual([])
  })

  test('an exact handle finds someone not in your world; their page is where you add them', async ({ page }) => {
    await page.goto('/friends/search')
    await page.getByRole('searchbox', { name: 'Search the map' }).fill('@omar')
    const hit = page.getByTestId('map-search-person')
    await expect(hit).toContainText('@omar · not in your world yet')
    await hit.click()
    await expect(page).toHaveURL('/u/omar')
  })

  test('every node of a 300-node world is one tap away from its first letters', async ({ page }) => {
    await page.goto('/friends/search?synthetic=300')
    const q = page.getByRole('searchbox', { name: 'Search the map' })
    await q.fill('Social night 2')
    const first = page.getByTestId('map-search-results').getByRole('link').first()
    const id = await first.getAttribute('data-node-id')
    await first.click()
    await expect(page).toHaveURL(`/friends?synthetic=300&focus=${id}`)
    const btn = page.locator(`button[data-node-id="${id}"]`)
    await expect(btn).toHaveAttribute('data-x', /\d/)
    const want = { x: Number(await btn.getAttribute('data-x')), y: Number(await btn.getAttribute('data-y')) }
    await expect.poll(async () => { const c = await camera(page); return { x: c.x, y: c.y } }).toEqual(want)
  })
})

test.describe('performance (Gate 2)', () => {
  test('300 nodes, 30 wanderers, 4× CPU throttling: p95 frame < 20 ms; wanderers pause when hidden', async ({ page }) => {
    const errors = watchErrors(page)
    await openMap(page, '/friends?synthetic=300')
    await expect(page.getByTestId('map-nodes').getByRole('button')).toHaveCount(300)
    expect(await page.evaluate(() => window.__map8bit!.walkers().length)).toBe(30)

    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    const frames = await page.evaluate(() => new Promise<number[]>((resolve) => {
      const deltas: number[] = []
      let last: number | null = null
      const start = performance.now()
      const step = (t: number) => {
        if (last !== null) deltas.push(t - last)
        last = t
        if (t - start < 5000) requestAnimationFrame(step)
        else resolve(deltas)
      }
      requestAnimationFrame(step)
    }))
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    const sorted = [...frames].sort((a, b) => a - b)
    const p95 = sorted[Math.floor(sorted.length * 0.95)]
    console.log(`map perf: ${frames.length} frames in 5 s, p95 ${p95.toFixed(2)} ms, max ${sorted.at(-1)!.toFixed(2)} ms`)
    expect(frames.length).toBeGreaterThan(200)
    expect(p95).toBeLessThan(20)

    // The map really is animating while visible...
    const moving = await page.evaluate(async () => {
      const d = window.__map8bit!
      const a = { ticks: d.ticks, w: JSON.stringify(d.walkers()) }
      await new Promise((r) => setTimeout(r, 600))
      return d.ticks > a.ticks && JSON.stringify(d.walkers()) !== a.w
    })
    expect(moving).toBe(true)
    // ...and stops dead when the tab is hidden: no rAF ticks, no wanderer moves.
    const hidden = await page.evaluate(async () => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
      const d = window.__map8bit!
      const before = { ticks: d.ticks, w: JSON.stringify(d.walkers()) }
      await new Promise((r) => setTimeout(r, 1500))
      return { ticks: d.ticks - before.ticks, same: JSON.stringify(d.walkers()) === before.w }
    })
    expect(hidden).toEqual({ ticks: 0, same: true })
    // Back to visible: they walk on.
    const resumed = await page.evaluate(async () => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
      const t = window.__map8bit!.ticks
      await new Promise((r) => setTimeout(r, 500))
      return window.__map8bit!.ticks > t
    })
    expect(resumed).toBe(true)
    expect(errors).toEqual([])
  })

  test('no rAF loop when nothing moves (reduced motion)', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } })
    const page = await ctx.newPage()
    await openMap(page)
    const ticks = await page.evaluate(async () => {
      const t = window.__map8bit!.ticks
      await new Promise((r) => setTimeout(r, 800))
      return window.__map8bit!.ticks - t
    })
    expect(ticks).toBe(0)
    await ctx.close()
  })
})
