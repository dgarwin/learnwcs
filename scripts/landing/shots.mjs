// Takes the landing page's screenshots from the app's demo build (the fake
// data client), and writes them as WebP to apps/web/public/landing/.
//
//   (cd apps/web && npx vite --port 5199) &
//   node scripts/landing/shots.mjs
//
// The images are committed; rerun this after a shown screen changes.
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = join(ROOT, 'apps/web/public/landing')
const BASE = process.env.BASE ?? 'http://localhost:5199'

// [file, path, a test id to wait for]
const SHOTS = [
  ['organize', '/library', 'library-list'],
  ['practice', '/train/play?circuit=ci_rio_warmup', 'screen-train-play'],
  ['share', '/discover', null],
  ['progress', '/leaderboards', null],
]

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
const page = await ctx.newPage()
for (const [name, path, wait] of SHOTS) {
  await page.goto(BASE + path)
  if (wait) await page.getByTestId(wait).waitFor()
  await page.waitForTimeout(1500)
  const png = join(OUT, `${name}.png`)
  await page.screenshot({ path: png })
  // 520 px wide: sharp at the size the page shows them, small to load.
  execFileSync('convert', [png, '-resize', '520x', '-quality', '80', join(OUT, `${name}.webp`)])
  rmSync(png)
  console.log(name)
}
await browser.close()
