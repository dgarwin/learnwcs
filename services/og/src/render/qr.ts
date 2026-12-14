// QR codes drawn as rectangles: the `qrcode` library makes the module matrix,
// and each row's dark runs become one SVG rect, with a 4-module quiet zone.
import QRCode from 'qrcode'

export function qrMatrix(text: string): { size: number; dark: (x: number, y: number) => boolean } {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const { size, data } = qr.modules
  return { size, dark: (x, y) => data[y * size + x] === 1 }
}

/** An SVG of the code, `px` pixels square, dark modules on a light ground. */
export function qrSvg(text: string, px: number, dark = '#111114', light = '#f5f0e6'): string {
  const m = qrMatrix(text)
  const quiet = 4
  const n = m.size + quiet * 2
  let d = ''
  for (let y = 0; y < m.size; y++) {
    for (let x = 0; x < m.size; ) {
      if (!m.dark(x, y)) {
        x++
        continue
      }
      let w = 1
      while (x + w < m.size && m.dark(x + w, y)) w++
      d += `M${x + quiet} ${y + quiet}h${w}v1h${-w}z`
      x += w
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`
}
