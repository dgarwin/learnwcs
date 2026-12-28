// WS-LAUNCH: printable event QR posters (US Letter PDF), one per event, for
// the DC soft launch. Each has the event's name, its pixel mascot in a little
// studio, a big QR code for eventCodeUrl (scanning it adds the event to your
// world, S13/S14), and the code in text for typing in by hand.
//
//   npm run posters                       every SEED event, to dist/posters/
//   npm run posters -- --source firestore events from Firestore (FIRESTORE_EMULATOR_HOST, or ADC)
//   npm run posters -- --out some/dir --origin https://trainwcs.com --only ev_bop
//
// Pure JS: pdf-lib for the PDF, qrcode for the code (embedded as a crisp PNG).
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { PDFDocument, StandardFonts, rgb, type PDFPage, type RGB } from 'pdf-lib'
import QRCode from 'qrcode'
import { SEED, eventCodeUrl } from '@8bit/shared'
import type { EventDoc } from '@8bit/shared'
import { spritePixels } from '../../apps/web/src/pixel/sprite.ts'

export const PAGE = { w: 612, h: 792 } // US Letter, points
const MARGIN = 48

const hex = (h: string): RGB => {
  const n = Number.parseInt(h.slice(1), 16)
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}
const INK = hex('#1a1408')
const GOLD = hex('#ffc94a')
const WALL = hex('#2b2350')
const WOOD = hex('#6b4a32')
const MUTED = hex('#4a4a55')

const DAYS: Record<string, string> = { MO: 'Mondays', TU: 'Tuesdays', WE: 'Wednesdays', TH: 'Thursdays', FR: 'Fridays', SA: 'Saturdays', SU: 'Sundays' }

/** "Thursdays, 8:00 PM to 11:30 PM" from the event's RRULE and times. */
export function whenLine(e: Pick<EventDoc, 'schedule' | 'startTime' | 'endTime'>): string {
  const by = /BYDAY=([A-Z,]+)/.exec(e.schedule)?.[1]?.split(',').map((d) => DAYS[d]).filter(Boolean) ?? []
  const clock = (t: string) => {
    const [h, m] = t.split(':').map(Number)
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
  }
  return `${by.join(' and ') || 'Weekly'}, ${clock(e.startTime)} to ${clock(e.endTime)}`
}

/** Draws the mascot as rectangles (vector, sharp at any print size) on a tiny studio wall and floor. */
function drawStage(page: PDFPage, look: EventDoc['sprite'], cx: number, top: number) {
  const px = 5 // points per sprite pixel
  const stageW = 300
  const stageH = 200
  const x0 = cx - stageW / 2
  const y0 = top - stageH
  page.drawRectangle({ x: x0, y: y0 + 50, width: stageW, height: stageH - 50, color: WALL })
  page.drawRectangle({ x: x0, y: y0, width: stageW, height: 50, color: WOOD })
  // A few gold "fairy lights" along the wall, pixel style.
  for (let i = 0; i < 9; i++) page.drawRectangle({ x: x0 + 14 + i * 32, y: top - 22 - (i % 2) * 6, width: 6, height: 6, color: GOLD })
  // The sprite grid is 20×28 (with a one-pixel outline around it); PDF y grows upwards.
  const sx = cx - (20 * px) / 2
  const sy = y0 + 18 + 28 * px
  for (const p of spritePixels({ look, pose: 'dance' } as Parameters<typeof spritePixels>[0])) {
    page.drawRectangle({
      x: sx + p.x * px, y: sy - (p.y + p.h) * px, width: p.w * px, height: p.h * px,
      color: hex(p.color), opacity: p.opacity ?? 1,
    })
  }
}

function centered(page: PDFPage, text: string, y: number, size: number, font: Awaited<ReturnType<PDFDocument['embedFont']>>, color = INK) {
  const w = font.widthOfTextAtSize(text, size)
  page.drawText(text, { x: (PAGE.w - w) / 2, y, size, font, color })
}

/** Shrinks the size until the text fits the page width. */
function fit(text: string, size: number, font: Awaited<ReturnType<PDFDocument['embedFont']>>) {
  let s = size
  while (s > 14 && font.widthOfTextAtSize(text, s) > PAGE.w - 2 * MARGIN) s -= 2
  return s
}

export interface PosterOptions {
  origin?: string
}

/** One poster as PDF bytes. */
export async function makePoster(eventId: string, e: EventDoc, opts: PosterOptions = {}): Promise<Uint8Array> {
  const url = eventCodeUrl(opts.origin ?? 'https://trainwcs.com', e.code)
  const doc = await PDFDocument.create()
  doc.setTitle(`${e.name}: scan to add it to WCS Trainer`)
  doc.setSubject(url)
  doc.setKeywords([eventId, e.code])
  doc.setProducer('WCS Trainer posters')
  doc.setCreator('scripts/posters')
  const page = doc.addPage([PAGE.w, PAGE.h])
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const mono = await doc.embedFont(StandardFonts.CourierBold)

  centered(page, 'WCS TRAINER', PAGE.h - MARGIN - 10, 16, bold, MUTED)
  centered(page, e.name, PAGE.h - MARGIN - 52, fit(e.name, 40, bold), bold)
  centered(page, `${whenLine(e)} · ${e.venue}`.slice(0, 90), PAGE.h - MARGIN - 76, 13, regular, MUTED)

  drawStage(page, e.sprite, PAGE.w / 2, PAGE.h - MARGIN - 92)

  // The QR: 4-module quiet zone, 16 px per module, drawn at about 3.4 in so phones scan it from a few feet.
  const png = await QRCode.toBuffer(url, { errorCorrectionLevel: 'M', margin: 4, scale: 16, color: { dark: '#000000', light: '#ffffff' } })
  const img = await doc.embedPng(png)
  const size = 280
  const qy = 150
  page.drawImage(img, { x: (PAGE.w - size) / 2, y: qy, width: size, height: size })

  centered(page, 'Scan to add this dance to your world', qy - 26, 18, bold)
  centered(page, 'or open trainwcs.com, tap Scan, and type the code', qy - 48, 12, regular, MUTED)
  const code = e.code
  const codeSize = 30
  const cw = mono.widthOfTextAtSize(code, codeSize)
  page.drawRectangle({ x: (PAGE.w - cw) / 2 - 16, y: qy - 102, width: cw + 32, height: 44, color: GOLD, borderColor: INK, borderWidth: 2 })
  page.drawText(code, { x: (PAGE.w - cw) / 2, y: qy - 90, size: codeSize, font: mono, color: INK })
  centered(page, url, MARGIN - 18, 9, regular, MUTED)
  return doc.save()
}

async function firestoreEvents(): Promise<Record<string, EventDoc>> {
  const { initializeApp } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  const projectId = process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? 'demo-8bitwcs'
  const db = getFirestore(initializeApp({ projectId }, 'posters'))
  const snap = await db.collection('events').get()
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as EventDoc]))
}

export async function main(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      out: { type: 'string', default: 'dist/posters' },
      origin: { type: 'string', default: 'https://trainwcs.com' },
      source: { type: 'string', default: 'seed' },
      only: { type: 'string', multiple: true },
    },
  })
  const events = values.source === 'firestore' ? await firestoreEvents() : (SEED.events as Record<string, EventDoc>)
  const out = resolve(values.out!)
  mkdirSync(out, { recursive: true })
  const written: string[] = []
  for (const [id, e] of Object.entries(events)) {
    if (values.only && !values.only.includes(id)) continue
    const file = join(out, `poster-${id}.pdf`)
    writeFileSync(file, await makePoster(id, e, { origin: values.origin }))
    written.push(file)
    console.log(`${file}  ${e.name}  ${eventCodeUrl(values.origin!, e.code)}`)
  }
  return written
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
