// Builds one review sheet per flow from docs/screens/**: node docs/gates/wave-2/contact-sheet.mjs
import { chromium } from 'playwright'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
const root = 'docs/screens'
const OUT = process.argv[2] ?? 'docs/gates/wave-2'
const only = process.argv[3]?.split(',')
const groups = [
  ['onboard', 'Onboarding and sharing (S1–S8, S13)', /^s\d/],
  ['studio', 'Studios and content (S6, S7, S20)'],
  ['map', 'World map (S10, S11)'],
  ['social', 'Find others and events (S12, S14)'],
  ['train', 'Training (S15–S19, S21)'],
  ['ranks', 'Ranks and progress (S22–S24)'],
  ['reminders', 'Reminders (S25)'],
  ['tidy', 'Wave 3: smart drills and the dance-card nudge'],
  ['analytics', 'Wave 3: feedback prompt'],
  ['launch', 'Wave 3: block, settings, privacy, terms, admin'],
]
const browser = await chromium.launch()
for (const [dir, title, filter] of groups) {
  if (only && !only.includes(dir)) continue
  const files = readdirSync(join(root, dir)).filter((f) => f.endsWith('.png') && (!filter || filter.test(f))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  const cells = files.map((f) => `<figure><img src="data:image/png;base64,${readFileSync(join(root, dir, f)).toString('base64')}"><figcaption>${f.replace('.png', '')}</figcaption></figure>`).join('')
  const page = await browser.newPage({ viewport: { width: 1660, height: 900 }, deviceScaleFactor: 1 })
  await page.setContent(`<style>body{margin:0;padding:24px;background:#1d2236;font:16px system-ui;color:#f5f0e6}h1{margin:0 0 16px;font-size:22px}
  main{display:grid;grid-template-columns:repeat(4,390px);gap:16px}figure{margin:0}img{width:390px;border-radius:8px;display:block;background:#fff}figcaption{padding:6px 0 0;font-size:14px;opacity:.85}</style><h1>${title}</h1><main>${cells}</main>`)
  await page.screenshot({ path: `${OUT}/sheet-${dir}.png`, fullPage: true })
  await page.close()
  console.log(dir, files.length)
}
await browser.close()
