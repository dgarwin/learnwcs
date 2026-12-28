// Draws the WCS Trainer app icons as pixel art and writes them to
// apps/web/public/icons/. Every icon is the same small bitmap (a gold "8" with
// a darker drop shadow, a tiny coral lead and teal follow dancing either side,
// and a strip of wooden floor) scaled up by a whole number, so edges stay crisp.
//
//   node scripts/icons/make-icons.mjs
//
// The PNGs are committed; rerun this after changing the design.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const out = join(root, 'apps/web/public/icons')

// Palette (tokens.css).
const C = {
  floor: [0x0b, 0x0b, 0x0d],
  gold: [0xff, 0xc9, 0x4a],
  shadow: [0xa8, 0x7a, 0x14],
  coral: [0xff, 0x7a, 0x66],
  teal: [0x3f, 0xd6, 0xc4],
  wood: [0x6b, 0x4a, 0x32],
}

// The design, one character per cell: G gold, c coral, t teal, w wood,
// . floor. 16 × 16 cells. The drop shadow is added below: every floor cell
// outside the "W" whose up-left neighbour is gold becomes shadow.
const GLYPH = [
  '................',
  '................',
  '...GG......GG...',
  '...GG......GG...',
  '...GG......GG...',
  '...GG..GG..GG...',
  '...GG..GG..GG...',
  '...GG.GGGG.GG...',
  '...GGGG..GGGG...',
  '.c.GGG....GGG.t.',
  'ccc.GG....GG.ttt',
  '.c............t.',
  'c.c..........t.t',
  '................',
  'wwwwwwwwwwwwwwww',
  '................',
]
// Floor cells reachable from the edge without crossing gold: the outside of
// the "W".
const outside = new Set()
const stack = [[0, 0]]
while (stack.length) {
  const [x, y] = stack.pop()
  if (x < 0 || y < 0 || y >= GLYPH.length || x >= GLYPH[0].length || outside.has(`${x},${y}`) || GLYPH[y][x] === 'G') continue
  outside.add(`${x},${y}`)
  stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
}
const ART = GLYPH.map((row, y) =>
  [...row]
    .map((ch, x) => (ch === '.' && outside.has(`${x},${y}`) && GLYPH[y - 1]?.[x - 1] === 'G' ? 's' : ch))
    .join(''),
)
const KEY = { G: C.gold, s: C.shadow, c: C.coral, t: C.teal, w: C.wood }

/**
 * Renders ART into a size × size PNG. `glyph` is the fraction of the icon the
 * 16-cell art may span; the scale is the largest whole number that fits, and the
 * art is centred. Everything outside the art is the floor colour.
 */
function render(size, glyph) {
  const cells = ART.length
  const scale = Math.max(1, Math.floor((size * glyph) / cells))
  const span = scale * cells
  const off = Math.floor((size - span) / 2)
  const png = new PNG({ width: size, height: size })
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = Math.floor((x - off) / scale)
      const cy = Math.floor((y - off) / scale)
      const ch = x >= off && y >= off && cx < cells && cy < cells ? ART[cy][cx] : '.'
      const [r, g, b] = KEY[ch] ?? C.floor
      const i = (y * size + x) * 4
      png.data[i] = r
      png.data[i + 1] = g
      png.data[i + 2] = b
      png.data[i + 3] = 255
    }
  }
  return { png: PNG.sync.write(png), scale, span }
}

const ICONS = [
  // name, size, fraction of the icon the art spans
  ['icon-192.png', 192, 0.84],
  ['icon-512.png', 512, 0.84],
  // Maskable: launchers crop to a circle of 80% of the width. The art's corners
  // must fall inside it: a 16-cell square of side s fits when s·√2 ≤ 0.8·size,
  // so s ≤ 0.565·size. 0.5625 gives 18 px cells (288 px of art).
  ['maskable-512.png', 512, 0.5625],
  ['apple-touch-icon.png', 180, 0.8],
  ['favicon-64.png', 64, 1],
]

mkdirSync(out, { recursive: true })
for (const [name, size, glyph] of ICONS) {
  const { png, scale, span } = render(size, glyph)
  writeFileSync(join(out, name), png)
  console.log(`${name.padEnd(22)} ${size}×${size}  cell ${scale}px  art ${span}px`)
}

// The tab icon is also built into index.html, so it shows before anything loads.
const html = join(out, '..', '..', 'index.html')
const fav = `data:image/png;base64,${readFileSync(join(out, 'favicon-64.png')).toString('base64')}`
writeFileSync(html, readFileSync(html, 'utf8').replace(/(<link rel="icon" type="image\/png" href=")[^"]*(")/, `$1${fav}$2`))
console.log('index.html             inline favicon')
