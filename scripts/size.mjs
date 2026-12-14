// Reports the gzipped size of the JavaScript that apps/web/dist/index.html loads
// first: its module scripts, their modulepreloads, and every chunk those import
// statically. Dynamic import() chunks are not counted. Fails over the budget.
//
//   node scripts/size.mjs [distDir] [--budget=250]
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const dist = resolve(root, args.find((a) => !a.startsWith('--')) ?? 'apps/web/dist')
const budgetKb = Number(args.find((a) => a.startsWith('--budget='))?.split('=')[1] ?? 250)
const KB = 1000

const htmlPath = join(dist, 'index.html')
if (!existsSync(htmlPath)) {
  console.error(`No ${htmlPath}. Run "npm run build" first.`)
  process.exit(1)
}
const html = readFileSync(htmlPath, 'utf8')

/** "/assets/x.js" or "./assets/x.js" → "assets/x.js" */
const norm = (p) => posix.normalize(p.replace(/^\//, ''))
const entries = new Set()
for (const m of html.matchAll(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/g)) entries.add(norm(m[1]))
for (const m of html.matchAll(/<link\b[^>]*\brel="modulepreload"[^>]*\bhref="([^"]+)"/g)) entries.add(norm(m[1]))
if (entries.size === 0) {
  console.error('index.html loads no module scripts')
  process.exit(1)
}

// Follow static imports: `import x from "./a.js"`, `export * from "./a.js"`, `import "./a.js"`.
const STATIC = /(?:\bfrom\s*|\bimport\s*)["'](\.{1,2}\/[^"']+\.js)["']/g
const seen = new Map()
const queue = [...entries]
while (queue.length) {
  const rel = queue.shift()
  if (seen.has(rel)) continue
  const file = join(dist, rel)
  if (!existsSync(file)) {
    console.error(`index.html references ${rel}, which is not in ${dist}`)
    process.exit(1)
  }
  const code = readFileSync(file)
  seen.set(rel, { raw: code.length, gz: gzipSync(code, { level: 9 }).length })
  for (const m of code.toString('utf8').matchAll(STATIC)) queue.push(posix.join(posix.dirname(rel), m[1]))
}

const rows = [...seen].sort((a, b) => b[1].gz - a[1].gz)
const total = rows.reduce((s, [, v]) => s + v.gz, 0)
const w = Math.max(...rows.map(([k]) => k.length))
console.log('First-load JavaScript (gzip -9):')
for (const [k, v] of rows) console.log(`  ${k.padEnd(w)}  ${(v.raw / KB).toFixed(1).padStart(7)} kB  ${(v.gz / KB).toFixed(1).padStart(6)} kB gz`)
console.log(`  ${'total'.padEnd(w)}  ${''.padStart(10)}  ${(total / KB).toFixed(1).padStart(6)} kB gz  (budget ${budgetKb} kB)`)
if (total > budgetKb * KB) {
  console.error(`Over budget by ${((total - budgetKb * KB) / KB).toFixed(1)} kB`)
  process.exit(1)
}
