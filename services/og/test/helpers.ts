import { readFileSync } from 'node:fs'
import { expect } from 'vitest'
import { SEED } from '@8bit/shared'

/** The app's real index.html source, as the shell. */
export const SHELL = readFileSync(new URL('../../../apps/web/index.html', import.meta.url), 'utf8')

export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/** Width and height from the PNG's IHDR chunk, after checking the signature. */
export function pngSize(buf: Buffer): { width: number; height: number } {
  expect(buf.subarray(0, 8).equals(PNG_SIGNATURE), 'PNG signature').toBe(true)
  expect(buf.subarray(12, 16).toString('latin1'), 'first chunk is IHDR').toBe('IHDR')
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

/** The content of <meta property|name="key">, unescaped back to text. */
export function meta(html: string, key: string): string | undefined {
  const m = new RegExp(`<meta (?:property|name)="${key.replace(/[.:]/g, '\\$&')}" content="([^"]*)"`).exec(html)
  return m?.[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

/** A copy of the SEED world with changes, for the memory store. */
export function seedWith(change: (s: typeof SEED) => void): typeof SEED {
  const s = structuredClone(SEED)
  change(s)
  return s
}

export const HOSTILE = `Mo"><script>alert('x')</script>&amp;`
