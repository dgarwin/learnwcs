import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { readFileSync, readdirSync } from 'node:fs'
// Render first: pdftoppm -r 150 -png -singlefile dist/posters/<file>.pdf <dir>/<name>
const dir = process.argv[2] ?? 'dist/posters'
for (const f of readdirSync(dir).filter((x) => x.endsWith('.png'))) {
  const png = PNG.sync.read(readFileSync(`${dir}/${f}`))
  const r = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
  console.log(f, png.width + 'x' + png.height, r ? r.data : 'NO QR')
}
