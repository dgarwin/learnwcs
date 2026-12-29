// Records the welcome page's clips: the app in use, from its demo build (the
// fake data client), as short looping MP4s (H.264, plays everywhere) plus a
// still to show first, in apps/web/public/landing/.
//
//   (cd apps/web && npx vite --port 5199) &
//   node scripts/landing/clips.mjs
//
// The camera is never real: a pixel dancer drawn in code (below) stands in for
// it, doing a triple step along the slot. The clips are committed; rerun this
// after a shown screen changes.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = join(ROOT, 'apps/web/public/landing')
const BASE = process.env.BASE ?? 'http://localhost:5199'
const W = 390
const H = 780

/** In the page: the camera is a canvas with a dancer on it. */
function fakeCamera() {
  const c = document.createElement('canvas')
  c.width = 360
  c.height = 640
  const g = c.getContext('2d')
  const px = 8 // one art pixel
  // The dancer, as rows of art pixels: h hair, s skin, t top, p pants, b shoes.
  const HEAD = ['.hhhh.', 'hhhhhh', 'hssssh', '.ssss.', '..ss..']
  const COLORS = { h: '#2b1b14', s: '#d9a07a', t: '#f2c14e', p: '#2f3e6b', b: '#151515' }
  const block = (x, y, rows) => rows.forEach((r, j) => [...r].forEach((ch, i) => {
    if (ch === '.') return
    g.fillStyle = COLORS[ch]
    g.fillRect(x + i * px, y + j * px, px, px)
  }))
  const start = performance.now()
  const draw = () => {
    const t = (performance.now() - start) / 1000
    // A studio: wall, mirror line, floor.
    g.fillStyle = '#3a3346'
    g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = '#4a4258'
    g.fillRect(0, 120, c.width, 8)
    g.fillStyle = '#7a5a3c'
    g.fillRect(0, 470, c.width, c.height - 470)
    g.fillStyle = '#6b4e33'
    for (let x = 0; x < c.width; x += 48) g.fillRect(x, 470, 4, c.height - 470)
    // Triple step: 1&2, 3&4 — a beat is 0.5 s; it travels along the slot and back.
    const beat = t * 2
    const along = Math.sin((t * Math.PI) / 4) * 70
    const bounce = Math.abs(Math.sin(beat * Math.PI)) * 6
    const x = Math.round((c.width / 2 + along - 3 * px) / px) * px
    const y = 250 - Math.round(bounce / 2) * 2
    block(x, y, HEAD)
    // Body and arms: arms swing with the step.
    g.fillStyle = COLORS.t
    g.fillRect(x - px, y + 5 * px, 8 * px, 6 * px)
    const arm = Math.sin(beat * Math.PI) > 0 ? 1 : 0
    g.fillRect(x - 2 * px, y + (5 + arm) * px, px, 5 * px)
    g.fillRect(x + 7 * px, y + (6 - arm) * px, px, 5 * px)
    g.fillStyle = COLORS.s
    g.fillRect(x - 2 * px, y + (10 + arm) * px, px, px)
    g.fillRect(x + 7 * px, y + (11 - arm) * px, px, px)
    // Legs: one steps forward each beat.
    const step = Math.floor(beat * 2) % 3
    g.fillStyle = COLORS.p
    const legL = step === 0 ? -1 : 0
    const legR = step === 1 ? 1 : 0
    g.fillRect(x + (0 + legL) * px, y + 11 * px, 2 * px, 9 * px)
    g.fillRect(x + (4 + legR) * px, y + 11 * px, 2 * px, 9 * px)
    g.fillStyle = COLORS.b
    g.fillRect(x + (-1 + legL) * px, y + 20 * px, 3 * px, px)
    g.fillRect(x + (4 + legR) * px, y + 20 * px, 3 * px, px)
    requestAnimationFrame(draw)
  }
  draw()
  const stream = c.captureStream(30)
  navigator.mediaDevices.getUserMedia = async () => stream
}

const pause = (page, ms) => page.waitForTimeout(ms)

// Each clip: what it does in the app, step by step, at a person's pace.
const CLIPS = {
  async practice(page, ready) {
    // One drill, start to finish: pick it, record a run, Mark completed, say how it felt.
    await page.goto(BASE + '/train')
    await page.locator('[data-testid=part-practice][data-ready=yes]').waitFor()
    ready()
    await pause(page, 1200)
    await page.getByTestId('way-saved').click()
    await page.getByRole('heading', { level: 1, name: 'Practice' }).waitFor()
    await pause(page, 600)
    await page.getByRole('button', { name: 'Drills', exact: true }).click()
    await pause(page, 700)
    await page.getByTestId('pick-it_rio_anchor').getByRole('button').first().click()
    await pause(page, 600)
    await page.getByTestId('practice-start').click()
    await page.getByTestId('screen-train-play').waitFor()
    await pause(page, 1300)
    await page.getByTestId('screen-start').click()
    await page.getByTestId('drill-camera').waitFor()
    await pause(page, 3500)
    await page.getByTestId('camera-stop').click()
    await pause(page, 600)
    await page.getByTestId('player-next').click()
    await page.getByTestId('rate-drills').waitFor()
    await pause(page, 1300)
    await page.getByTestId('rate-drills').getByRole('button').nth(1).click()
    await pause(page, 1800)
  },
  async progress(page, ready) {
    await page.goto(BASE + '/ranks')
    await page.getByTestId('calendar').waitFor()
    await page.getByTestId('recent-practice').locator('li').first().waitFor()
    ready()
    await pause(page, 1800)
    await page.mouse.wheel(0, 500)
    await pause(page, 1400)
    await page.mouse.wheel(0, -500)
    await pause(page, 600)
    // Within the app, as a person would: no page load in the middle.
    await page.getByTestId('open-leaderboards').click()
    await page.locator('#board-friends').waitFor()
    await pause(page, 1600)
    await page.mouse.wheel(0, 400)
    await pause(page, 1600)
  },
  async share(page, ready) {
    await page.goto(BASE + '/discover')
    await page.locator('.lib-row-item').first().waitFor()
    ready()
    await pause(page, 1600)
    await page.mouse.wheel(0, 300)
    await pause(page, 1000)
    await page.locator('.lib-row-item a').first().click()
    await pause(page, 1600)
    await page.mouse.wheel(0, 300)
    await pause(page, 1600)
  },
}

mkdirSync(OUT, { recursive: true })
const only = process.argv.slice(2)
const browser = await chromium.launch()
for (const [name, play] of Object.entries(CLIPS)) {
  if (only.length && !only.includes(name)) continue
  const dir = mkdtempSync(join(tmpdir(), 'clip-'))
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir, size: { width: W, height: H } } })
  await ctx.addInitScript(fakeCamera)
  const page = await ctx.newPage()
  const t0 = Date.now()
  // The clip starts once its first screen is drawn: no blank page or spinner.
  let start = 0
  await play(page, () => { start = Date.now() })
  await page.waitForTimeout(0)
  await ctx.close()
  const raw = join(dir, readdirSync(dir).find((f) => f.endsWith('.webm')))
  // A beat after it's drawn (fonts and pictures settle).
  const skip = String(Math.max(0, (start - t0) / 1000 + 0.3))
  // 260×520 at 15 fps: sharp at the size the page shows it, and small.
  const scale = 'fps=15,scale=260:520:flags=lanczos'
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', skip, '-i', raw, '-vf', scale, '-an', '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-crf', '30', '-preset', 'veryslow', '-movflags', '+faststart', join(OUT, `${name}.mp4`)])
  // The still shown first: the clip's first frame (also what reduced motion shows).
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', skip, '-i', raw, '-frames:v', '1', '-vf', 'scale=520:1040:flags=lanczos', '-quality', '80', join(OUT, `${name}.webp`)])
  rmSync(dir, { recursive: true, force: true })
  console.log(name)
}
await browser.close()
