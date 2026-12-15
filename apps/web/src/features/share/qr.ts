// QR codes for dance cards (S8), drawn as pixel art from the `qrcode` library's modules.
import { create } from 'qrcode'

/** The dark modules of a QR code as one SVG path, with a 4-module quiet zone. */
export function qrPath(text: string): { d: string; size: number } {
  const { modules } = create(text, { errorCorrectionLevel: 'M' })
  const n = modules.size
  const q = 4
  let d = ''
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!modules.get(y, x)) continue
      // Merge runs of dark modules on a row into one rectangle.
      let run = 1
      while (x + run < n && modules.get(y, x + run)) run++
      d += `M${x + q} ${y + q}h${run}v1h-${run}z`
      x += run - 1
    }
  }
  return { d, size: n + q * 2 }
}
