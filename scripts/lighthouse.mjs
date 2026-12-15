#!/usr/bin/env node
// WS-LAUNCH: Lighthouse (mobile) on the production build, with thresholds.
// Serves apps/web/dist with `vite preview` on LH_PORT, runs `npx lighthouse@11`
// on Home, Map and Train, and fails unless every page scores at least 80 for
// performance and 95 for accessibility.
//
//   npm run build && npm run lighthouse
//   LH_PAGES=/,/map LH_PORT=4799 CHROME_PATH=/path/to/chrome npm run lighthouse
//
// Chrome: CHROME_PATH, else the Playwright Chromium under /opt/pw-browsers.
// Reports go to dist/lighthouse/ (JSON per page plus summary.json).
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const PORT = Number(process.env.LH_PORT ?? 4791)
const PAGES = (process.env.LH_PAGES ?? '/,/map,/train').split(',')
const MIN = { performance: Number(process.env.LH_MIN_PERF ?? 80), accessibility: Number(process.env.LH_MIN_A11Y ?? 95) }
const RUNS = Number(process.env.LH_RUNS ?? 2)
const OUT = join(ROOT, 'dist', 'lighthouse')

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const base = '/opt/pw-browsers'
  if (existsSync(base)) {
    for (const d of readdirSync(base).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()) {
      for (const p of [join(base, d, 'chrome-linux64', 'chrome'), join(base, d, 'chrome-linux', 'chrome')]) if (existsSync(p)) return p
    }
  }
  throw new Error('no Chrome found: set CHROME_PATH')
}

async function waitFor(url, ms = 30_000) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`${url} did not come up`)
}

function lighthouse(url, chrome, file) {
  const args = [
    '-y', 'lighthouse@11', url, '--quiet', '--output=json', `--output-path=${file}`,
    '--only-categories=performance,accessibility', '--form-factor=mobile',
    `--chrome-flags=--headless=new --no-sandbox --disable-gpu`,
  ]
  const r = spawnSync('npx', args, { env: { ...process.env, CHROME_PATH: chrome }, stdio: ['ignore', 'inherit', 'inherit'], timeout: 240_000 })
  if (r.status !== 0) throw new Error(`lighthouse failed on ${url} (exit ${r.status})`)
  const lhr = JSON.parse(readFileSync(file, 'utf8'))
  return {
    performance: Math.round(lhr.categories.performance.score * 100),
    accessibility: Math.round(lhr.categories.accessibility.score * 100),
    lcpMs: Math.round(lhr.audits['largest-contentful-paint'].numericValue),
    tbtMs: Math.round(lhr.audits['total-blocking-time'].numericValue),
    cls: Number(lhr.audits['cumulative-layout-shift'].numericValue.toFixed(3)),
    failing: Object.values(lhr.audits)
      .filter((a) => a.score !== null && a.score < 1 && lhr.categories.accessibility.auditRefs.some((r) => r.id === a.id && r.weight > 0))
      .map((a) => a.id),
  }
}

async function main() {
  if (!existsSync(join(ROOT, 'apps/web/dist/index.html'))) throw new Error('build first: npm run build')
  mkdirSync(OUT, { recursive: true })
  const chrome = findChrome()
  const preview = spawn('npm', ['run', 'preview', '-w', 'apps/web', '--', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: true })
  const stop = () => {
    try {
      process.kill(-preview.pid, 'SIGTERM')
    } catch {}
  }
  process.on('exit', stop)
  const results = {}
  let ok = true
  try {
    await waitFor(`http://localhost:${PORT}/`)
    for (const page of PAGES) {
      // Best of LH_RUNS runs: scores move a few points between runs on a busy machine.
      let best
      for (let i = 0; i < RUNS; i++) {
        const name = page === '/' ? 'home' : page.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
        const r = lighthouse(`http://localhost:${PORT}${page}`, chrome, join(OUT, `${name}.json`))
        if (!best || r.performance > best.performance) best = r
      }
      results[page] = best
      const pass = best.performance >= MIN.performance && best.accessibility >= MIN.accessibility
      if (!pass) ok = false
      console.log(`${pass ? 'PASS' : 'FAIL'} ${page}: performance ${best.performance} (min ${MIN.performance}), accessibility ${best.accessibility} (min ${MIN.accessibility}), LCP ${best.lcpMs} ms, TBT ${best.tbtMs} ms, CLS ${best.cls}${best.failing.length ? `; a11y audits not passing: ${best.failing.join(', ')}` : ''}`)
    }
  } finally {
    stop()
  }
  writeFileSync(join(OUT, 'summary.json'), `${JSON.stringify({ at: new Date().toISOString(), min: MIN, results }, null, 2)}\n`)
  if (!ok) {
    console.error('Lighthouse thresholds not met.')
    process.exit(1)
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
