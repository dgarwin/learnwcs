// "Me" on Share your board: your own practice as a story picture, drawn in the
// browser (no server picture needed): your dancer, days and minutes this
// month, this week's minutes, and your link as a QR code. The screen shows this
// very picture, so what you see is what gets shared and saved.
import type { SpriteLook } from '@8bit/shared'
import { create } from 'qrcode'
import { spritePixels } from '../../pixel/sprite.ts'

export interface MeCardData {
  name: string
  look?: Partial<SpriteLook>
  days: number
  minutes: number
  weekMinutes: number
  month: string
  link: string
}

export const ME_HEADLINE = (d: Pick<MeCardData, 'days'>) => `I trained ${d.days} ${d.days === 1 ? 'day' : 'days'} this month`

/** Drawn in 560-wide units on a 1080×1920 story picture, the size of every other share picture. */
const OUT_W = 1080
const OUT_H = 1920
const K = OUT_W / 560
const W = 560
const H = OUT_H / K
/** The QR tile, the same share of the width as on the board pictures (230 of 1080). */
const QR = 120

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (g.measureText(next).width > maxW && line) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

/** The picture as a PNG file, or null where the browser can't draw one. */
export async function meCardFile(d: MeCardData): Promise<File | null> {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = OUT_W
  canvas.height = OUT_H
  const g = canvas.getContext('2d')
  if (!g) return null
  g.scale(K, K)
  g.imageSmoothingEnabled = false
  try {
    await document.fonts?.ready
  } catch {
    /* draw with what we have */
  }
  const head = "'Head Digits', 'Pixelify Sans', monospace"
  const body = "Figtree, system-ui, sans-serif"
  g.fillStyle = '#2b2350'
  g.fillRect(0, 0, W, H)
  g.strokeStyle = '#ffc94a'
  g.lineWidth = 6
  g.strokeRect(3, 3, W - 6, H - 6)

  g.fillStyle = '#ffc94a'
  g.font = `700 28px ${head}`
  g.fillText(`8 BIT WCS · ${d.month}`, 36, 70)
  g.fillStyle = '#f5f0e6'
  g.font = `700 48px ${head}`
  wrap(g, ME_HEADLINE(d), W - 72).forEach((l, i) => g.fillText(l, 36, 140 + i * 54))

  // The dancer, 10× on the 20×28 grid.
  const s = 10
  const ox = (W - 20 * s) / 2
  const oy = 330
  for (const p of spritePixels({ look: d.look, pose: 'dance' })) {
    if (!p.color) continue
    g.globalAlpha = p.opacity ?? 1
    g.fillStyle = p.color
    g.fillRect(ox + p.x * s, oy + p.y * s, p.w * s, p.h * s)
  }
  g.globalAlpha = 1
  g.fillStyle = '#f5f0e6'
  g.font = `700 30px ${body}`
  g.textAlign = 'center'
  g.fillText(d.name, W / 2, oy + 28 * s + 46)

  const stats: [number, string][] = [[d.days, 'days this month'], [d.minutes, 'min this month'], [d.weekMinutes, 'min this week']]
  stats.forEach(([n, label], i) => {
    const cx = 36 + (W - 72) * (i + 0.5) / 3
    g.fillStyle = '#ffc94a'
    g.font = `700 56px ${head}`
    g.fillText(String(n), cx, 760)
    g.fillStyle = '#b2b2bd'
    g.font = `500 22px ${body}`
    g.fillText(label, cx, 796)
  })
  g.textAlign = 'left'
  drawQr(g, d.link, 36, H - 36 - QR, QR)
  const tx = 36 + QR + 20
  g.fillStyle = '#f5f0e6'
  g.font = `500 24px ${body}`
  g.fillText('Practice with me', tx, H - 36 - QR / 2 - 6)
  g.fillStyle = '#ffc94a'
  g.font = `700 24px ${body}`
  g.fillText(d.link.replace(/^https?:\/\//, ''), tx, H - 36 - QR / 2 + 26, W - tx - 30)

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
  return blob ? new File([blob], '8bitwcs-my-practice.png', { type: 'image/png' }) : null
}

/** A QR code on a cream tile exactly `size` px square, at a whole number of pixels per module. */
function drawQr(g: CanvasRenderingContext2D, text: string, lx: number, ly: number, lsize: number) {
  // In whole device pixels, so every module is the same crisp square.
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  const x = Math.round(lx * K)
  const y = Math.round(ly * K)
  const size = Math.round(lsize * K)
  const { modules } = create(text, { errorCorrectionLevel: 'M' })
  const n = modules.size
  const m = Math.max(1, Math.floor(size / (n + 8)))
  const off = Math.floor((size - n * m) / 2)
  g.fillStyle = '#f5f0e6'
  g.fillRect(x, y, size, size)
  g.fillStyle = '#111114'
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (modules.get(r, c)) g.fillRect(x + off + c * m, y + off + r * m, m, m)
  g.restore()
}
