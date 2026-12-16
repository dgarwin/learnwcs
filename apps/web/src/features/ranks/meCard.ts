// "Me" on Share your board: your own practice as a story picture, drawn in the
// browser (no server picture needed): your dancer, days and minutes in the
// last 4 weeks, this week's minutes and your link.
import type { SpriteLook } from '@8bit/shared'
import { spritePixels } from '../../pixel/sprite.ts'

export interface MeCardData {
  name: string
  look?: Partial<SpriteLook>
  days28: number
  minutes28: number
  weekMinutes: number
  month: string
  link: string
}

export const ME_HEADLINE = (d: Pick<MeCardData, 'days28'>) => `I trained ${d.days28} ${d.days28 === 1 ? 'day' : 'days'} in the last 4 weeks`

const W = 560
const H = 996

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
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  if (!g) return null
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

  const stats: [number, string][] = [[d.days28, 'days'], [d.minutes28, 'minutes'], [d.weekMinutes, 'min this week']]
  stats.forEach(([n, label], i) => {
    const cx = 36 + (W - 72) * (i + 0.5) / 3
    g.fillStyle = '#ffc94a'
    g.font = `700 56px ${head}`
    g.fillText(String(n), cx, 760)
    g.fillStyle = '#b2b2bd'
    g.font = `500 24px ${body}`
    g.fillText(label, cx, 796)
  })
  g.textAlign = 'left'
  g.fillStyle = '#f5f0e6'
  g.font = `500 26px ${body}`
  g.fillText('Practice with me', 36, 900)
  g.fillStyle = '#ffc94a'
  g.font = `700 28px ${body}`
  g.fillText(d.link.replace(/^https?:\/\//, ''), 36, 940)

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
  return blob ? new File([blob], '8bitwcs-my-practice.png', { type: 'image/png' }) : null
}
