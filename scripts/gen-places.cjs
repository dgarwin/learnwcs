// Makes apps/web/src/features/settings/places.txt: for each 4-character
// geohash cell with a town of 15,000 people or more, the biggest one, so
// Settings › Location can name an area ("Newark, NJ") on the phone, without
// sending where anyone is to a geocoding service.
//
// One line per cell: the cell, the town, then "|" and a US/CA/AU state
// ("PA") or "#" and a country code ("#FR"; "PA" alone would be Panama). Place names are from GeoNames (CC BY 4.0), by way of the
// all-the-cities package. To remake it:
//   mkdir /tmp/places && (cd /tmp/places && npm i all-the-cities@3.1.0)
//   node scripts/gen-places.cjs /tmp/places/node_modules/all-the-cities
const fs = require('node:fs')
const path = require('node:path')

const cities = require(path.resolve(process.argv[2] ?? 'node_modules/all-the-cities'))
const OUT = path.join(__dirname, '../apps/web/src/features/settings/places.txt')
const MIN = 15_000
const B32 = '0123456789bcdefghjkmnpqrstuvwxyz'

function encode(lat, lng, n) {
  const la = [-90, 90], lo = [-180, 180]
  let h = '', bits = 0, ch = 0, even = true
  while (h.length < n) {
    const r = even ? lo : la, v = even ? lng : lat, mid = (r[0] + r[1]) / 2
    if (v >= mid) { ch = ch * 2 + 1; r[0] = mid } else { ch = ch * 2; r[1] = mid }
    even = !even
    if (++bits === 5) { h += B32[ch]; bits = 0; ch = 0 }
  }
  return h
}

const STATES = new Set(['US', 'CA', 'AU'])
const tag = (c) => (STATES.has(c.country) && /^[A-Z]{2,3}$/.test(c.adminCode) ? `|${c.adminCode}` : `#${c.country}`)
// "Washington, D.C." would read "Washington, D.C., DC".
const nameOf = (c) => c.name.replace(/, D\.C\.$/, '').replace(/[|#\n]/g, ' ')

const best = new Map()
for (const c of cities) {
  if (c.population < MIN) continue
  const [lng, lat] = c.loc.coordinates
  const cell = encode(lat, lng, 4)
  const b = best.get(cell)
  if (!b || c.population > b.population) best.set(cell, c)
}
const lines = [...best].sort(([a], [b]) => (a < b ? -1 : 1)).map(([cell, c]) => `${cell}${nameOf(c)}${tag(c)}`)
fs.writeFileSync(OUT, lines.join('\n') + '\n')
console.log(`${lines.length} cells → ${path.relative(process.cwd(), OUT)}`)
