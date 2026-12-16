// Gate 1, pixel kit (TECH_DESIGN.md section 10):
//  - visual snapshots of Sprite (every facing × pose × arms × legs) and Studio
//    (every room, items on and off) at DPR 1, 2 and 3, within 0.1% of the baselines;
//  - no blurring: pixels read back from a DPR 2 screenshot are palette colours only;
//  - Studio hotspots are reachable and usable from the keyboard, with names;
//  - the port matches the canvas mockup pixel for pixel (and, with
//    PIXEL_SIDE_BY_SIDE=1, writes docs/pixel/side-by-side.png).
import { expect, test, type Page } from '@playwright/test'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const FACINGS = ['front', 'side', 'back']
const POSES = ['stand', 'dance']
const ARMS = ['down', 'forward']
const LEGS = ['together', 'step']
const ROOMS = ['den', 'loft', 'garage', 'rooftop']
const SPRITES = FACINGS.flatMap((f) => POSES.flatMap((p) => ARMS.flatMap((a) => LEGS.map((l) => `sprite-${f}-${p}-${a}-${l}`))))
const STUDIOS = ROOMS.flatMap((r) => [`studio-${r}-on`, `studio-${r}-off`])

// The page background and the default look's palette (src/pixel/sprite.ts).
const BACKGROUND = '#0b0b0d'
const PALETTE = ['#141018', '#4a2a17', '#e0a878', '#ff7a66', '#26324f', '#f5f0e6']

test.use({ viewport: { width: 1200, height: 900 }, isMobile: false, hasTouch: false })

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

async function openKit(page: Page) {
  await page.goto('/dev/pixel')
  await expect(page.getByTestId('screen-dev-pixel')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** Decodes a PNG in the page and returns its RGBA pixels. */
async function decode(page: Page, png: Buffer) {
  // The RGBA bytes come back as one base64 string: a JSON array of numbers
  // for a 2x studio screenshot (millions of values) is slow enough to time
  // the test out on CI.
  const r = await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { colorSpace: 'srgb' })!
    ctx.drawImage(bmp, 0, 0)
    const data = ctx.getImageData(0, 0, bmp.width, bmp.height).data
    let bin = ''
    for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode(...data.subarray(i, i + 0x8000))
    return { width: bmp.width, height: bmp.height, data: btoa(bin) }
  }, png.toString('base64'))
  return { width: r.width, height: r.height, data: new Uint8Array(Buffer.from(r.data, 'base64')) }
}

const hex = (d: ArrayLike<number>, i: number) => '#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')

for (const dpr of [1, 2, 3]) {
  test.describe(`DPR ${dpr}`, () => {
    test.use({ deviceScaleFactor: dpr })

    test(`Sprite snapshots, every facing × pose × arms × legs @${dpr}x`, async ({ page }) => {
      const errors = watchErrors(page)
      await openKit(page)
      for (const id of SPRITES) {
        await expect.soft(page.getByTestId(id)).toHaveScreenshot(`${id}-dpr${dpr}.png`, { maxDiffPixelRatio: 0.001 })
      }
      expect(errors).toEqual([])
    })

    test(`Studio snapshots, every room with items on and off @${dpr}x`, async ({ page }) => {
      const errors = watchErrors(page)
      await openKit(page)
      for (const id of STUDIOS) {
        await expect.soft(page.getByTestId(id)).toHaveScreenshot(`${id}-dpr${dpr}.png`, { maxDiffPixelRatio: 0.001 })
      }
      expect(errors).toEqual([])
    })
  })
}

test.describe('no blur', () => {
  test.use({ deviceScaleFactor: 2 })

  test('a sprite at DPR 2 reads back as palette colours only, with edges on whole grid pixels', async ({ page }) => {
    await openKit(page)
    const allowed = new Set([BACKGROUND, ...PALETTE])
    for (const id of ['sprite-front-stand-down-together', 'sprite-side-dance-forward-step', 'sprite-front-dance-down-together']) {
      const el = page.getByTestId(id).locator('svg')
      const box = (await el.boundingBox())!
      expect(Number.isInteger(box.x) && Number.isInteger(box.y), `${id} sits on whole CSS pixels`).toBe(true)
      const img = await decode(page, await el.screenshot())
      // Scale 4 at DPR 2: every grid pixel is 8×8 device pixels; the frame is 22×30 grid pixels.
      const cell = 8
      expect([img.width, img.height]).toEqual([22 * cell, 30 * cell])
      const bad = new Map<string, number>()
      // Every row except the translucent shadow (grid row 27, frame row 28).
      for (let y = 0; y < img.height; y++) {
        if (Math.floor(y / cell) === 28) continue
        for (let x = 0; x < img.width; x++) {
          const c = hex(img.data, (y * img.width + x) * 4)
          if (!allowed.has(c)) bad.set(c, (bad.get(c) ?? 0) + 1)
        }
      }
      expect(Object.fromEntries(bad), `blended colours in ${id}`).toEqual({})
      // Along the torso row, colour changes happen only on grid-pixel boundaries.
      const y = 12 * cell + cell / 2
      for (let x = 1; x < img.width; x++) {
        if (hex(img.data, (y * img.width + x) * 4) !== hex(img.data, (y * img.width + x - 1) * 4)) {
          expect(x % cell, `${id}: edge at device x=${x}`).toBe(0)
        }
      }
    }
  })
})

test('Studio hotspots: Tab reaches each, Enter opens it, each has a name and a focus ring', async ({ page }) => {
  const errors = watchErrors(page)
  await openKit(page)
  const studio = page.getByTestId('studio-den-on')
  const expected = [
    ['video', 'Video: Sugar push basics'],
    ['song', 'Song: Stay (slow WCS)'],
    ['note', 'Note: Anchor, then stretch'],
    ['drill', 'Drill: Triple-step ladder'],
  ]
  await expect(studio.getByRole('button')).toHaveCount(4)
  await expect(page.getByTestId('studio-loft-off').getByRole('button')).toHaveCount(0)
  // Start from the top of the page: the den's hotspots are the first tab stops.
  await page.locator('body').focus()
  for (const [slot, name] of expected) {
    await page.keyboard.press('Tab')
    const button = studio.getByRole('button', { name })
    await expect(button).toBeFocused()
    const ring = await button.evaluate((b) => {
      const s = getComputedStyle(b)
      return { style: s.outlineStyle, width: s.outlineWidth }
    })
    expect(ring).toEqual({ style: 'solid', width: '3px' })
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('studio-tapped')).toHaveText(`Tapped: ${slot}`)
  }
  expect(errors).toEqual([])
})

test.describe('canvas mockup side by side', () => {
  test.use({ deviceScaleFactor: 2 })

  const PAIRS = [
    { mock: 'sprite-front-stand.html', ours: 'sprite-front-stand-down-together', title: 'Sprite · front, stand' },
    { mock: 'sprite-side-dance-forward-step.html', ours: 'sprite-side-dance-forward-step', title: 'Sprite · side, dance, arms forward, legs step' },
    { mock: 'sprite-back-stand.html', ours: 'sprite-back-stand-down-together', title: 'Sprite · back, stand' },
    { mock: 'studio-den-all-items.html', ours: 'studio-den-on', title: 'Studio · den, all items' },
  ]

  test('the port renders exactly like the canvas components', async ({ page, browser }) => {
    await openKit(page)
    const mockPage = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1200, height: 900 } })
    const shots: { title: string; mock: Buffer; ours: Buffer; diff: number }[] = []
    for (const p of PAIRS) {
      const html = readFileSync(join(ROOT, 'docs/pixel/mockup', p.mock), 'utf8')
      const width = p.mock.startsWith('studio') ? 480 : undefined
      await mockPage.setContent(
        `<!doctype html><body style="margin:0;padding:16px;background:${BACKGROUND}"><div id="m" style="display:inline-block;line-height:0;${width ? `width:${width}px` : ''}">${html}</div></body>`,
      )
      const mock = await mockPage.locator('#m').screenshot()
      // The tap glow (an infinite pulse) rests at no shadow, so only the art is compared.
      const ours = await page.getByTestId(p.ours).screenshot({ animations: 'disabled' })
      const a = await decode(page, mock)
      const b = await decode(page, ours)
      expect([b.width, b.height], `${p.title}: size`).toEqual([a.width, a.height])
      let diff = 0
      for (let i = 0; i < a.data.length; i += 4) if (hex(a.data, i) !== hex(b.data, i)) diff++
      expect(diff, `${p.title}: pixels that differ from the mockup`).toBe(0)
      shots.push({ title: p.title, mock, ours, diff })
    }
    await mockPage.close()

    if (process.env.PIXEL_SIDE_BY_SIDE) {
      const sheet = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 2000, height: 900 } })
      const img = (b: Buffer) => `<img style="image-rendering:pixelated" src="data:image/png;base64,${b.toString('base64')}">`
      await sheet.setContent(`<!doctype html><body style="margin:0;padding:24px;background:${BACKGROUND};color:#f5f0e6;font:16px/1.4 system-ui,sans-serif">
        <h1 style="margin:0 0 8px;font-size:22px">8 Bit WCS pixel kit: canvas mockup (left) and the port (right), at 2× device pixels</h1>
        <p style="margin:0 0 16px;color:#b2b2bd">Mockup: the canvas component's own script run with the same props (docs/pixel/render-mockup.mjs). Port: /dev/pixel in the built app.</p>
        ${shots.map((s) => `<section style="margin-bottom:24px"><h2 style="margin:0 0 8px;font-size:16px">${s.title} · ${s.diff} pixels differ</h2>
          <div style="display:flex;gap:32px;align-items:flex-start"><figure style="margin:0">${img(s.mock)}<figcaption style="color:#b2b2bd">canvas mockup</figcaption></figure>
          <figure style="margin:0">${img(s.ours)}<figcaption style="color:#b2b2bd">src/pixel port</figcaption></figure></div></section>`).join('')}
      </body>`)
      mkdirSync(join(ROOT, 'docs/pixel'), { recursive: true })
      writeFileSync(join(ROOT, 'docs/pixel/side-by-side.png'), await sheet.screenshot({ fullPage: true }))
      await sheet.close()
    }
  })
})
