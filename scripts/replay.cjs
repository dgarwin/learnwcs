#!/usr/bin/env node
// Replays a player's journey from an analytics log and checks the site ends up where theirs did.
//
//   node scripts/replay.cjs <events.json> [--session ID] [--url URL] [--shots DIR] [--strict] [--headed]
//
// The log is a JSON array of analytics events (window.__eightbitwcs.download() saves one; a collector
// returns the same shape). The tool:
//   1. picks one session (the latest with player actions, or --session),
//   2. opens the site with that session's saved progress, screen size and shuffle seed,
//   3. re-enacts every player action at the same moment: on the same beat of the music while it plays,
//      otherwise after the same pause as the player took,
//   4. before each action, compares the live state with the state the player had, and reports any drift.
// Exit code: 0 when the journey matched, 1 when a key part of the state drifted and --strict is set, 2 on a crash.
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).

const fs = require('fs')
const path = require('path')

let chromium
try {
  ;({ chromium } = require('playwright'))
} catch {
  console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium')
  process.exit(2)
}

// ---- arguments
const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const opt = (name, dflt) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : dflt
}
const file = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !['--strict', '--headed'].includes(args[i - 1])))
if (!file) {
  console.error('Usage: node scripts/replay.cjs <events.json> [--session ID] [--url URL] [--shots DIR] [--strict] [--headed]')
  process.exit(2)
}
const url = opt('--url', 'http://localhost:4180/')
const shots = opt('--shots')
const strict = flag('--strict')

// ---- pick the session
const all = JSON.parse(fs.readFileSync(file, 'utf8'))
const bySession = new Map()
for (const e of all) {
  if (!bySession.has(e.session)) bySession.set(e.session, [])
  bySession.get(e.session).push(e)
}
const wanted = opt('--session')
const sessionId = wanted ?? [...bySession.keys()].reverse().find((s) => bySession.get(s).some((e) => e.action))
const events = (bySession.get(sessionId) ?? []).sort((a, b) => a.seq - b.seq)
if (!events.length) {
  console.error(`No events for session ${sessionId}. Sessions in the log: ${[...bySession.keys()].join(', ')}`)
  process.exit(2)
}
const start = events.find((e) => e.name === 'session.start') ?? events[0]
const seed = start.props?.seed ?? 1
const actions = events.filter((e) => e.action)

// ---- what to compare
const get = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o)
// Hard: where the player is in the site and the script. Soft: things a few milliseconds can change.
const HARD = ['progress.place', 'progress.role', 'page.week', 'page.moment', 'page.finished', 'screen.modals', 'game.stage', 'game.title', 'game.end', 'game.text', 'game.menu']
const SOFT = ['game.cursor', 'game.player.x', 'game.player.y', 'game.player.steps', 'game.partner.x', 'game.partner.y', 'game.held', 'game.typed']
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
// At the very end, only what cannot be caught mid-change: the recording may stop a frame after any event.
const FINAL = ['progress.place', 'progress.role', 'page.week', 'page.finished', 'screen.modals', 'game.stage']
function compare(recorded, live, groups = [['hard', HARD], ['soft', SOFT]]) {
  const out = []
  for (const [kind, keys] of groups)
    for (const k of keys) {
      // A key the recording did not have (another screen, an older build) is not a drift.
      if (get(recorded, k) === undefined) continue
      if (!same(get(recorded, k), get(live, k))) out.push({ kind, key: k, recorded: get(recorded, k), live: get(live, k) })
    }
  return out
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const first = events[0].state
  const browser = await chromium.launch({ headless: !flag('--headed'), args: ['--autoplay-policy=no-user-gesture-required'] })
  const ctx = await browser.newContext({ viewport: { width: first.screen?.w ?? 390, height: first.screen?.h ?? 760 } })
  // Before the site's own code runs: replay mode (fixed seed, nothing sent anywhere) and, on the first load only,
  // the player's saved progress. A reload during the replay (Start over) keeps whatever the replay has done since.
  await ctx.addInitScript(
    ([cfg, progress]) => {
      sessionStorage.setItem('eightbitwcs:replay', JSON.stringify(cfg))
      if (!sessionStorage.getItem('eightbitwcs:replay-init')) {
        sessionStorage.setItem('eightbitwcs:replay-init', '1')
        localStorage.clear()
        if (progress) localStorage.setItem('boogie-buddy:progress:v1', JSON.stringify(progress))
      }
    },
    [{ seed, session: sessionId }, first.progress],
  )
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  await page.waitForFunction(() => window.__eightbitwcs)
  if (shots) fs.mkdirSync(shots, { recursive: true })

  const live = () => page.evaluate(() => window.__eightbitwcs.snapshot())
  const drifts = []
  let prev = null
  let prevAt = Date.now()
  console.log(`Replaying session ${sessionId}: ${actions.length} actions over ${((actions.at(-1)?.t ?? 0) / 1000).toFixed(1)}s, seed ${seed}`)

  for (const e of actions) {
    // When: on the player's beat while the music plays (rhythm games are judged on it), else after the same pause.
    const beat = e.state.audio?.playing ? e.state.audio.beat : null
    const pause = prev ? e.t - prev.t : 0
    const deadline = Date.now() + pause + 8000
    // A held direction keeps you walking, so let go after the same number of steps the player took.
    const steps = e.name === 'game.release' ? e.state.game?.player?.steps : undefined
    if (steps !== undefined)
      while (Date.now() < deadline) {
        const n = await page.evaluate(() => window.__eightbitwcs.snapshot().game?.player?.steps).catch(() => undefined)
        if (n === undefined || n >= steps) break
        await sleep(2)
      }
    else for (;;) {
      const s = await page.evaluate(() => window.__eightbitwcs?.snapshot().audio).catch(() => null)
      if (beat !== null && s?.playing) {
        if (s.beat >= beat) break
      } else if (Date.now() - prevAt >= pause) break
      if (Date.now() > deadline) break
      await sleep(4)
    }
    await page.waitForFunction(() => window.__eightbitwcs).catch(() => {})
    // Then sync: give the site a moment to reach the player's state (a step finishing, text typing out),
    // so one slow frame does not send the rest of the journey down another path.
    let diff = []
    // Not while a direction is held: waiting would only walk you further.
    const syncBy = steps === undefined && !(await page.evaluate(() => window.__eightbitwcs.snapshot().game?.held).catch(() => null)) ? Date.now() + 1500 : 0
    do {
      diff = compare(e.state, await live().catch(() => ({})))
      if (!diff.length) break
      await sleep(4)
    } while (Date.now() < syncBy)
    // Mid-walk, a frame either way is normal: report it, but not as a break in the journey.
    for (const d of diff) drifts.push({ seq: e.seq, t: e.t, action: e.name, ...d, kind: steps === undefined ? d.kind : 'soft' })

    // Do what the player did.
    const kind = e.name.startsWith('game.') ? e.name.slice(5) : null
    // An A that only finished the typewriter text: if the replay's text is already out, pressing would skip a line.
    const rg = e.state.game
    const lg = (await live().catch(() => ({}))).game
    if (kind === 'A' && rg?.text && rg.typed === false && lg?.typed === true && lg.text === rg.text) {
      prev = e
      prevAt = Date.now()
      continue
    }
    if (kind) await page.evaluate(([k, a]) => window.__eightbitwcs.input(k, a), [kind, e.props?.arg])
    else if (e.name === 'click') {
      const ok = await page.evaluate((desc) => {
        const el = desc === 'scrim' ? document.querySelector('.menu-scrim') : window.__eightbitwcs.find(desc)
        if (!el) return false
        el.click()
        return true
      }, e.props.target)
      if (!ok) drifts.push({ seq: e.seq, t: e.t, action: e.name, kind: 'hard', key: 'click target', recorded: e.props.target, live: 'not on screen' })
      // Start over reloads the page.
      await page.waitForLoadState('domcontentloaded').catch(() => {})
    }
    if (shots) await page.screenshot({ path: path.join(shots, `${String(e.seq).padStart(4, '0')}-${e.name.replace(/\W+/g, '_')}.png`) }).catch(() => {})
    prev = e
    prevAt = Date.now()
  }

  // Let the last action land, then compare with where the player finished.
  const last = events.at(-1)
  await sleep(Math.max(300, last.t - (prev?.t ?? 0)))
  for (const d of compare(last.state, await live(), [['hard', FINAL]])) drifts.push({ seq: last.seq, t: last.t, action: `after ${last.name}`, ...d })
  await browser.close()

  const hard = drifts.filter((d) => d.kind === 'hard')
  const soft = drifts.length - hard.length
  for (const d of drifts.slice(0, +(opt("--show", 60))))
    console.log(`${d.kind === 'hard' ? '✗' : '~'} #${d.seq} ${d.action} ${d.key}: recorded ${JSON.stringify(d.recorded)} · replay ${JSON.stringify(d.live)}`)
  if (drifts.length > 60) console.log(`… and ${drifts.length - 60} more`)
  for (const m of errors) console.log(`page error: ${m}`)
  console.log(`\n${actions.length} actions replayed. ${hard.length} hard drift(s), ${soft} soft drift(s), ${errors.length} page error(s).`)
  console.log(hard.length || errors.length ? 'The replay did not follow the player’s journey exactly.' : 'The replay followed the player’s journey.')
  process.exit(strict && (hard.length || errors.length) ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(2)
})
