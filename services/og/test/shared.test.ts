// The shared drill or collection picture (/img/shared/:shareId.png): its
// first five drills and how many more, who shared it, and a code that opens
// the link page.
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { SEED, type ShareDoc } from '@8bit/shared'
import { createApp } from '../src/app.ts'
import { memoryStore } from '../src/store.ts'
import { sharedView } from '../src/views.ts'

const ORIGIN = 'https://trainwcs.com'
const drill = (title: string) => ({ title, seconds: 60 })
const big: ShareDoc = { ...SEED.shares.sh_maya_warmup, title: 'Boogie L1 Week 1', drills: ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((t) => drill(`Drill ${t}`)) }

describe('a shared collection’s picture', () => {
  it('counts its drills, names the first five and says how many more', () => {
    const v = sharedView('c-u_maya-x', big, ORIGIN)
    expect(v.lede).toBe('7 drills')
    expect(v.names).toEqual(['Drill A', 'Drill B', 'Drill C', 'Drill D', 'Drill E'])
    expect(v.more).toBe(2)
    expect(v.by.name).toBe(SEED.users.u_maya.displayName)
    expect(v.url).toBe(`${ORIGIN}/shared/c-u_maya-x`)
  })
  it('a drill shows how to do it instead of a list', () => {
    const v = sharedView('d-1', { ...big, kind: 'drill', title: 'Anchor', drills: [{ title: 'Anchor', text: 'Settle  on 5\nand 6.' }] }, ORIGIN)
    expect(v.kicker).toContain('A DRILL')
    expect(v.lede).toBe('Settle on 5 and 6.')
    expect(v.names).toEqual([])
  })
  it('is a PNG at both sizes whose code opens the link page; a missing link is a 404', async () => {
    const app = createApp({ store: memoryStore(), origin: ORIGIN, log: () => {}, shell: async () => '' })
    for (const size of ['link', 'story'] as const) {
      const res = await app.request(`/img/shared/sh_maya_warmup.png?size=${size}`)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('image/png')
      const img = PNG.sync.read(Buffer.from(await res.arrayBuffer()))
      expect([img.width, img.height]).toEqual(size === 'link' ? [1200, 630] : [1080, 1920])
      expect(jsQR(new Uint8ClampedArray(img.data), img.width, img.height)?.data, size).toBe(`${ORIGIN}/shared/sh_maya_warmup`)
    }
    expect((await app.request('/img/shared/nope.png')).status).toBe(404)
    expect((await app.request('/img/shared/..%2Fusers.png')).status).toBe(404)
  })
})
