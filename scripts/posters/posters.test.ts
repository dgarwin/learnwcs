// The posters print as working codes: the QR is pulled back out of each PDF
// (the embedded image stream, inflated to pixels) and decoded with jsQR.
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import jsQR from 'jsqr'
import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { SEED, eventCodeUrl } from '@8bit/shared'
import type { EventDoc } from '@8bit/shared'
import { PAGE, main, makePoster, whenLine } from './posters.ts'

/** Every RGB image in the PDF, as RGBA pixels. */
async function images(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes)
  const out: { width: number; height: number; data: Uint8ClampedArray }[] = []
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue
    const d = obj.dict
    if (d.get(PDFName.of('Subtype')) !== PDFName.of('Image')) continue
    if (d.get(PDFName.of('ColorSpace')) !== PDFName.of('DeviceRGB')) continue
    const width = (d.get(PDFName.of('Width')) as PDFNumber).asNumber()
    const height = (d.get(PDFName.of('Height')) as PDFNumber).asNumber()
    const rgbBytes = inflateSync(obj.contents)
    expect(rgbBytes.length).toBe(width * height * 3)
    const data = new Uint8ClampedArray(width * height * 4)
    for (let i = 0, j = 0; i < rgbBytes.length; i += 3, j += 4) {
      data[j] = rgbBytes[i]
      data[j + 1] = rgbBytes[i + 1]
      data[j + 2] = rgbBytes[i + 2]
      data[j + 3] = 255
    }
    out.push({ width, height, data })
  }
  return { doc, out }
}

function pageText(doc: PDFDocument): string {
  const contents = doc.getPage(0).node.Contents()
  const streams = contents instanceof PDFRawStream ? [contents] : contents ? (contents as unknown as { asArray(): unknown[] }).asArray().map((r) => doc.context.lookup(r as never)) : []
  return streams.map((s) => inflateSync((s as PDFRawStream).contents).toString('latin1')).join('\n')
}

describe('event posters', () => {
  for (const [id, e] of Object.entries(SEED.events as Record<string, EventDoc>)) {
    it(`${e.name}: one Letter page whose QR decodes to eventCodeUrl, with the code in text`, async () => {
      const pdf = await makePoster(id, e)
      expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe('%PDF-')
      const { doc, out } = await images(pdf)
      expect(doc.getPageCount()).toBe(1)
      expect(doc.getPage(0).getSize()).toEqual({ width: PAGE.w, height: PAGE.h })
      expect(out).toHaveLength(1)
      const qr = jsQR(out[0].data, out[0].width, out[0].height)
      expect(qr?.data).toBe(eventCodeUrl('https://trainwcs.com', e.code))
      expect(doc.getTitle()).toContain(e.name)
      // The code and the name are printed as text (pdf-lib writes text as hex strings in the page's content stream).
      const text = pageText(doc)
      expect(text).toContain(`<${Buffer.from(e.code, 'latin1').toString('hex').toUpperCase()}>`)
      expect(text).toContain(`<${Buffer.from(e.name, 'latin1').toString('hex').toUpperCase()}>`)
    })
  }

  it('uses the origin it is given', async () => {
    const pdf = await makePoster('ev_bop', SEED.events.ev_bop as EventDoc, { origin: 'https://staging.trainwcs.com/' })
    const { out } = await images(pdf)
    expect(jsQR(out[0].data, out[0].width, out[0].height)?.data).toBe('https://staging.trainwcs.com/e/code/BOPNIGHT')
  })

  it('says when the dance is', () => {
    expect(whenLine({ schedule: 'FREQ=WEEKLY;BYDAY=TH', startTime: '20:00', endTime: '23:30' })).toBe('Thursdays, 8:00 PM to 11:30 PM')
    expect(whenLine({ schedule: 'FREQ=WEEKLY;BYDAY=SA,SU', startTime: '12:05', endTime: '00:00' })).toBe('Saturdays and Sundays, 12:05 PM to 12:00 AM')
  })

  it('the CLI writes one PDF per event', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'posters-'))
    const files = await main(['--out', dir])
    expect(readdirSync(dir).sort()).toEqual(Object.keys(SEED.events).map((id) => `poster-${id}.pdf`).sort())
    for (const f of files) expect(readFileSync(f).length).toBeGreaterThan(2000)
  })
})
