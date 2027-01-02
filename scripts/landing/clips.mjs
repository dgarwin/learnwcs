// Records the welcome page's clips: the app in use, from its demo build (the
// fake data client), as short looping MP4s (H.264, plays everywhere) plus a
// still to show first, in apps/web/public/landing/.
//
//   (cd apps/web && npx vite --port 5199) &
//   node scripts/landing/og-demo.ts &   (the share pictures)
//   node scripts/landing/clips.mjs [name…]
//
// The camera is never real: a pixel dancer drawn in code (below) stands in for
// it, doing a triple step along the slot. Nor is a drill's YouTube video: a
// player drawn the same way, with a coach dancing, stands in for it. The clips are committed; rerun this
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

/**
 * A pixel dancer doing a triple step in a studio, drawn on canvas `c` for as
 * long as the page lives. The fake camera films one; the fake drill video
 * shows another (a coach, in other colours).
 */
function studioDancer(c, COLORS) {
  const g = c.getContext('2d')
  const px = 8 // one art pixel
  // The dancer, as rows of art pixels: h hair, s skin, t top, p pants, b shoes.
  const HEAD = ['.hhhh.', 'hhhhhh', 'hssssh', '.ssss.', '..ss..']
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
}

/** In the page: the camera is a canvas with a dancer on it (you). */
const fakeCamera = `${studioDancer}
  ;(() => {
    const c = document.createElement('canvas')
    c.width = 360
    c.height = 640
    studioDancer(c, { h: '#2b1b14', s: '#d9a07a', t: '#f2c14e', p: '#2f3e6b', b: '#151515' })
    const stream = c.captureStream(30)
    navigator.mediaDevices.getUserMedia = async () => stream
  })()`

/**
 * The drill's video (YouTube can't be reached while recording): a player
 * with the coach dancing the drill, the counts called, a play bar moving.
 */
const fakeVideo = `<!doctype html><html><head><style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; font: 600 14px system-ui, sans-serif; color: #fff; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .count { position: absolute; top: 12px; right: 14px; font-size: 22px; font-weight: 800; text-shadow: 0 2px 4px #000; }
  .bar { position: absolute; left: 12px; right: 12px; bottom: 14px; height: 4px; background: rgba(255,255,255,.35); border-radius: 2px; }
  .bar i { display: block; height: 100%; width: 0; background: #ff3b30; border-radius: 2px; }
  .time { position: absolute; left: 12px; bottom: 24px; font-size: 12px; text-shadow: 0 1px 3px #000; }
</style></head><body>
<canvas width="360" height="640"></canvas>
<div class="count"></div><div class="time"></div><div class="bar"><i></i></div>
<script>(${studioDancer})(document.querySelector('canvas'), { h: '#d9d9d9', s: '#8a5a3c', t: '#5fb3e6', p: '#222', b: '#f5f5f5' })
  const start = performance.now(), LEN = 45
  const counts = ['1', '2', '3 &', '4', '5 &', '6', '7', '8']
  const tick = () => {
    const t = (performance.now() - start) / 1000 + 7
    document.querySelector('.count').textContent = counts[Math.floor(t * 2) % 8]
    document.querySelector('.bar i').style.width = (100 * (t % LEN) / LEN) + '%'
    const s = Math.floor(t % LEN)
    document.querySelector('.time').textContent = '0:' + String(s).padStart(2, '0') + ' / 0:45'
    requestAnimationFrame(tick)
  }
  tick()
</script></body></html>`

/**
 * In the page: a pixel finger that shows each tap. It glides to the button,
 * presses (a ring pulses where it touches), and lifts away.
 */
function fakeFinger() {
  const make = () => {
    if (document.getElementById('clip-finger')) return
    const style = document.createElement('style')
    style.textContent = `
      #clip-finger { position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: none; opacity: 0;
        transition: transform 650ms cubic-bezier(.3,.7,.3,1), opacity 250ms; will-change: transform; }
      #clip-finger svg { display: block; transform-origin: 16px 2px; transition: transform 120ms;
        filter: drop-shadow(1px 0 0 #111) drop-shadow(-1px 0 0 #111) drop-shadow(0 1px 0 #111) drop-shadow(0 -1px 0 #111) drop-shadow(0 4px 6px rgba(0,0,0,.5)); }
      #clip-finger.down svg { transform: scale(.88) translateY(2px); }
      #clip-ring { position: fixed; z-index: 2147483646; pointer-events: none; width: 44px; height: 44px; margin: -22px 0 0 -22px;
        border-radius: 50%; border: 4px solid #ffc94a; background: rgba(255,201,74,.25); opacity: 0; transform: scale(.4); }
      #clip-ring.on { animation: clip-ring 600ms ease-out; }
      @keyframes clip-ring { 0% { opacity: 1; transform: scale(.4); } 100% { opacity: 0; transform: scale(1.6); } }`
    document.head.appendChild(style)
    const f = document.createElement('div')
    f.id = 'clip-finger'
    // A hand pointing up, the fingertip at (16, 0).
    f.innerHTML = `<svg width="42" height="57" viewBox="0 0 14 19" shape-rendering="crispEdges">
      <path fill="#ffe0c2" d="M4 0h3v8H4zM7 6h2v3H7zM9 7h2v3H9zM11 8h2v3h-2zM3 8h10v8H3zM1 10h2v3H1zM4 16h8v3H4z"/>
      <path fill="#f0b98c" d="M7 9h1v2H7zM9 10h1v2H9zM4 15h8v1H4z"/></svg>`
    const r = document.createElement('div')
    r.id = 'clip-ring'
    document.body.append(f, r)
  }
  const at = (x, y) => `translate(${x - 16}px, ${y - 1}px)`
  window.__finger = {
    show(x, y, fromX, fromY) {
      make()
      const f = document.getElementById('clip-finger')
      f.style.transition = 'none'
      f.style.transform = at(fromX, fromY)
      void f.offsetWidth
      f.style.transition = ''
      f.style.opacity = '1'
      f.style.transform = at(x, y)
    },
    move(x, y) { make(); document.getElementById('clip-finger').style.transform = at(x, y) },
    press(x, y) {
      document.getElementById('clip-finger').classList.add('down')
      const r = document.getElementById('clip-ring')
      r.style.left = `${x}px`
      r.style.top = `${y}px`
      r.classList.remove('on')
      void r.offsetWidth
      r.classList.add('on')
    },
    lift(x, y) {
      const f = document.getElementById('clip-finger')
      if (!f) return
      f.classList.remove('down')
      f.style.transform = at(x + 50, y + 80)
      f.style.opacity = '0'
    },
  }
}

const pause = (page, ms) => page.waitForTimeout(ms)

/** A tap a viewer can follow: the finger comes to it, presses, then it's tapped. */
async function tap(page, loc) {
  await loc.scrollIntoViewIfNeeded()
  const b = await loc.boundingBox()
  const [x, y] = [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)]
  await page.evaluate(([x, y]) => window.__finger.show(x, y, x + 70, y + 160), [x, y])
  await pause(page, 800)
  await page.evaluate(([x, y]) => window.__finger.press(x, y), [x, y])
  await pause(page, 220)
  await loc.click()
  await page.evaluate(([x, y]) => window.__finger.lift(x, y), [x, y]).catch(() => {})
  await pause(page, 900)
}

/** A swipe that scrolls: the finger drags up (or down) while the page moves. */
async function swipe(page, dy) {
  const x = 200
  const [y0, y1] = dy > 0 ? [600, 300] : [300, 600]
  await page.evaluate(([x, y0]) => window.__finger.show(x, y0, x + 60, y0 + 120), [x, y0])
  await pause(page, 700)
  await page.evaluate(() => document.getElementById('clip-finger').classList.add('down'))
  await page.mouse.move(x, 400)
  await page.evaluate(([x, y1]) => window.__finger.move(x, y1), [x, y1])
  for (let i = 0; i < 10; i++) {
    await page.mouse.wheel(0, dy / 10)
    await pause(page, 60)
  }
  await page.evaluate(([x, y1]) => window.__finger.lift(x, y1), [x, y1])
  await pause(page, 900)
}

/** Typing, a letter at a time. */
async function typeIn(page, loc, text) {
  await tap(page, loc)
  await loc.pressSequentially(text, { delay: 90 })
  await pause(page, 700)
}

// Each clip: what it does in the app, step by step, slowly enough to follow.
// practice, progress, share and discover are on the welcome page; smart is the
// tutorial's drill (next, rate, collection, sharedrill and friend are spare).
const CLIPS = {
  async practice(page, ready) {
    // Smart practice in six taps: Smart practice, Start (the best drills are
    // already ticked), Start, Complete, how it felt, Done. One drill
    // today (Smart practice's settings, set beforehand).
    await page.addInitScript(() => localStorage.setItem('8bit.smartPrefs', JSON.stringify({ library: 1, discover: 0, difficulty: 'right', age: 'month' })))
    await page.goto(BASE + '/train')
    await page.locator('[data-testid=part-practice][data-ready=yes]').waitFor()
    ready()
    await pause(page, 1200)
    await tap(page, page.getByTestId('way-smart'))
    await page.getByTestId('smart-picks').waitFor()
    await pause(page, 1500)
    await tap(page, page.getByTestId('smart-start'))
    await page.getByTestId('screen-train-play').waitFor()
    await pause(page, 1200)
    await tap(page, page.getByTestId('screen-start'))
    await page.getByTestId('drill-camera').waitFor()
    await pause(page, 3000)
    // Stop the camera, then Complete, through to the end: Start (after the first), then Complete, per drill.
    await tap(page, page.getByTestId('camera-stop'))
    while (!(await page.getByTestId('rate-drills').count())) {
      if (!(await page.getByTestId('player-next').count())) await tap(page, page.getByTestId('screen-start'))
      await tap(page, page.getByTestId('player-next'))
      await pause(page, 500)
    }
    await pause(page, 900)
    // How each felt, then Done.
    const feels = ['Just right', 'Hard', 'Easy', 'Just right']
    const rows = await page.getByTestId('rate-drills').locator('li[data-testid^=rate-]').all()
    for (const [i, r] of rows.entries()) await tap(page, r.getByRole('button', { name: feels[i % feels.length] }))
    await pause(page, 700)
    await tap(page, page.getByRole('link', { name: 'Done' }))
    await pause(page, 1500)
  },
  // The tutorial drill's clip: a drill, from its screen. Start,
  // Complete, how it felt, and a note with the pencil.
  async smart(page, ready) {
    await page.goto(BASE + '/train/play?item=it_rio_anchor')
    await page.getByTestId('screen-start').waitFor()
    ready()
    await pause(page, 1500)
    await tap(page, page.getByTestId('screen-start'))
    await page.getByTestId('drill-camera').waitFor()
    await pause(page, 3000)
    await tap(page, page.getByTestId('camera-stop'))
    await tap(page, page.getByTestId('player-next'))
    const row = page.getByTestId('rate-it_rio_anchor')
    await row.waitFor()
    await row.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await pause(page, 1000)
    await tap(page, row.getByRole('button', { name: 'Hard' }))
    await pause(page, 900)
    await tap(page, page.getByTestId('note-open-it_rio_anchor'))
    await typeIn(page, page.getByRole('textbox', { name: /^Notes on/ }), 'Weight back on the anchor')
    await pause(page, 1800)
  },
  // Spare now (the tutorial was three drills): each only the very next thing to do on a drill.
  async next(page, ready) {
    // Tutorial 1: watched it? Complete, and on to the next drill.
    await page.goto(BASE + '/train/play?mix=' + encodeURIComponent('i.it_rio_anchor.60,i.it_wren_walk.60'))
    await page.getByTestId('screen-start').waitFor()
    ready()
    await pause(page, 1500)
    await tap(page, page.getByTestId('screen-start'))
    await tap(page, page.getByTestId('player-next'))
    await page.getByText('2 of 2', { exact: true }).waitFor()
    await pause(page, 2000)
  },
  async rate(page, ready) {
    // Tutorial 3: Complete, say how it felt, Done.
    await page.goto(BASE + '/train/play?item=it_rio_anchor')
    await page.getByTestId('screen-start').waitFor()
    ready()
    await pause(page, 1200)
    await tap(page, page.getByTestId('screen-start'))
    await tap(page, page.getByTestId('player-next'))
    await page.getByTestId('rate-drills').waitFor()
    await pause(page, 900)
    await swipe(page, 400)
    await tap(page, page.getByTestId('rate-drills').locator('li').first().getByRole('button', { name: 'Just right' }))
    await pause(page, 600)
    await tap(page, page.getByRole('link', { name: 'Done' }))
    await pause(page, 1500)
  },
  async progress(page, ready) {
    // First some practice, so the log has drills and how each felt (in the app, so it's kept).
    await page.goto(BASE + '/train/play?mode=log')
    await page.getByRole('radiogroup', { name: 'Your collections' }).getByRole('radio').first().click()
    await page.getByRole('button', { name: /^Log/ }).click()
    const card = page.getByTestId('rate-drills')
    await card.getByRole('group').first().waitFor()
    const feels = ['Just right', 'Hard', 'Easy', 'Just right']
    const groups = await card.getByRole('group').all()
    for (const [i, g] of groups.entries()) await g.getByRole('button', { name: feels[i % feels.length] }).click()
    await page.getByRole('link', { name: 'Done' }).click()
    await page.getByRole('link', { name: 'History' }).click()
    await page.getByTestId('trained').locator('.rk-bar').first().waitFor()
    await page.getByTestId('recent-practice').locator('li').first().waitFor()
    ready()
    // History is the point: what you trained these four weeks and how it felt, the numbers, then each practice.
    await pause(page, 2500)
    await swipe(page, 500)
    await pause(page, 1500)
    // A drill in the log: its page, with each time you did it and how it felt.
    const drill = page.getByTestId('recent-practice').locator('a.log-drill-link').first()
    await drill.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await pause(page, 900)
    await tap(page, drill)
    await page.getByTestId('content-title').waitFor()
    await pause(page, 1200)
    await swipe(page, 300)
    await pause(page, 2200)
  },
  async share(page, ready) {
    // A collection in your library › Share: its picture, with a QR code to scan, and the share sheet.
    await page.goto(BASE + '/library')
    const row = page.getByTestId('lib-ci_rio_warmup')
    await row.waitFor()
    ready()
    await pause(page, 1500)
    await tap(page, row.locator('a').first())
    await page.getByTestId('circuit-share').waitFor()
    await pause(page, 1200)
    await tap(page, page.getByTestId('circuit-share'))
    await page.getByTestId('share-image').waitFor()
    await pause(page, 2500)
    await tap(page, page.getByTestId('share-sheet'))
    await pause(page, 2200)
  },
  async discover(page, ready) {
    // Discover: open a drill someone shared, save a copy to your library.
    await page.goto(BASE + '/discover')
    await page.locator('.lib-row-item').first().waitFor()
    ready()
    await pause(page, 1800)
    await swipe(page, 300)
    await tap(page, page.locator('.lib-row-item a').first())
    await pause(page, 1200)
    const save = page.getByTestId('save-to-library')
    if (await save.count()) await tap(page, save)
    await pause(page, 1800)
  },
  async collection(page, ready) {
    // Library › + Collection: a name, a few drills, Save.
    await page.goto(BASE + '/library')
    await page.getByTestId('library-add-circuit').waitFor()
    ready()
    await pause(page, 1500)
    await tap(page, page.getByTestId('library-add-circuit'))
    await typeIn(page, page.getByRole('textbox', { name: 'Name' }), 'Morning triples')
    await tap(page, page.getByRole('button', { name: '+ Add drills' }))
    const pick = page.getByTestId('circuit-candidates')
    await tap(page, pick.getByRole('button').nth(0))
    await tap(page, pick.getByRole('button').nth(1))
    await tap(page, page.getByRole('button', { name: /^Add 2 drills/ }))
    await pause(page, 600)
    await tap(page, page.getByRole('button', { name: 'Save collection' }))
    await pause(page, 2200)
  },
  async sharedrill(page, ready) {
    // Your drill › Share › a link to send.
    await page.goto(BASE + '/c/it_me_frame')
    await page.getByRole('link', { name: 'Share this drill' }).waitFor()
    ready()
    await pause(page, 1600)
    await tap(page, page.getByRole('link', { name: 'Share this drill' }))
    await page.getByTestId('share-image').waitFor()
    await pause(page, 1800)
    await tap(page, page.getByTestId('share-sheet'))
    await pause(page, 2200)
  },
  async friend(page, ready) {
    // Friends › Share my dance card: a link and a QR code to scan.
    await page.goto(BASE + '/friends')
    await page.getByTestId('map-share').waitFor()
    ready()
    await pause(page, 1800)
    await tap(page, page.getByTestId('map-share'))
    await page.getByTestId('share-sheet').waitFor()
    await pause(page, 2000)
    await tap(page, page.getByTestId('share-sheet'))
    await pause(page, 2500)
  },
}

mkdirSync(OUT, { recursive: true })
const only = process.argv.slice(2)
const browser = await chromium.launch()
for (const [name, play] of Object.entries(CLIPS)) {
  if (only.length && !only.includes(name)) continue
  const dir = mkdtempSync(join(tmpdir(), 'clip-'))
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir, size: { width: W, height: H } }, permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.addInitScript({ content: fakeCamera })
  await ctx.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: fakeVideo }))
  await ctx.addInitScript(fakeFinger)
  const page = await ctx.newPage()
  // Share pictures from the og service on the demo world (og-demo.ts), when it runs.
  await page.route('**/img/**', async (route) => {
    const u = new URL(route.request().url())
    const res = await fetch(`http://localhost:5198${u.pathname}${u.search}`).catch(() => null)
    if (!res?.ok) return route.continue()
    await route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(await res.arrayBuffer()) })
  })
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
