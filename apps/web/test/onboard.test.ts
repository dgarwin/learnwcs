// WS-ONBOARD unit tests: handles, the save step's work against the fake
// client, scan parsing, QR round trips and dance-card sharing.
import { friendshipId, SEED } from '@8bit/shared'
import { create } from 'qrcode'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '../src/data/client.ts'
import { createFakeClient } from '../src/data/fake.ts'
import { DEFAULT_DRAFT, _resetDraftCache, readDraft, resetDraft, writeDraft, type Draft } from '../src/features/onboarding/draft.ts'
import { afterSave, finishOnboarding, handleBase, handleCandidates, starterItem } from '../src/features/onboarding/finish.ts'
import { previewItems, shareReady, tourTarget } from '../src/features/onboarding/helpers.ts'
import { decodeFrame } from '../src/features/scan/decode.ts'
import { parseScan } from '../src/features/scan/parse.ts'
import { qrPath } from '../src/features/share/qr.ts'
import { cardLink, isPng, shareMyCard } from '../src/features/share/shareCard.ts'

const draft = (patch: Partial<Draft> = {}): Draft => ({ ...DEFAULT_DRAFT, name: 'Sam Rivera', ...patch })

describe('handles', () => {
  it('come from the name, lowercase, 3–20 long', () => {
    expect(handleBase('Sam O’Neil')).toBe('sam_oneil')
    expect(handleBase('Zoë Ångström')).toBe('zoe_angstrom')
    expect(handleBase('Al')).toBe('al_wcs')
    expect(handleBase('!!!')).toBe('dancer')
    expect(handleBase('A very very long dancer name indeed')).toHaveLength(15)
  })
  it('candidates are unique and all valid', () => {
    const c = handleCandidates('Maya', 6, () => 0.5)
    expect(c[0]).toBe('maya')
    expect(new Set(c).size).toBe(c.length)
    for (const h of c) expect(h).toMatch(/^[a-z0-9_]{3,20}$/)
  })
})

describe('finishOnboarding (fake client, a brand-new visitor)', () => {
  it('claims a free handle, saves the profile, and makes the friendship on both sides', async () => {
    const c = createFakeClient({ newUser: true })
    const res = await finishOnboarding(c, draft({ from: 'maya', catchphrase: 'One more song!', room: 'garage' }), { random: () => 0.1 })
    expect(res.handle).toBe('sam_rivera')
    const me = await c.me()
    expect(me).toMatchObject({ handle: 'sam_rivera', displayName: 'Sam Rivera', catchphrase: 'One more song!', studio: { room: 'garage' } })
    expect(res.friend?.handle).toBe('maya')
    expect(c.db.friendships[friendshipId(c.uid, SEED.handles.maya.uid)]).toBeTruthy()
    expect((await c.friends()).map((f) => f.handle)).toContain('maya')
  })

  it('tries the next handle when one is taken', async () => {
    const c = createFakeClient({ newUser: true })
    const res = await finishOnboarding(c, draft({ name: 'Maya' }), { random: () => 0.1 })
    expect(res.handle).not.toBe('maya')
    expect(res.handle).toMatch(/^maya_\d+$/)
  })

  it('saves the one shared thing, and a re-run does not add it twice', async () => {
    const c = createFakeClient({ newUser: true })
    const d = draft({ share: { type: 'note', text: 'Bring water shoes' } })
    const first = await finishOnboarding(c, d)
    expect(first.item).toMatchObject({ type: 'note', title: 'Bring water shoes' })
    await finishOnboarding(c, d)
    const mine = await c.items({ kind: 'user', id: c.uid })
    expect(mine.filter((i) => i.title === 'Bring water shoes')).toHaveLength(1)
  })

  it('never overwrites a dancer the account already had (signing in to another account mid-sign-up)', async () => {
    const c = createFakeClient()
    const before = await c.me()
    const res = await finishOnboarding(c, draft({ name: 'Boo', catchphrase: 'New me' }))
    expect(res).toEqual({ handle: before!.handle, returning: true })
    expect(await c.me()).toEqual(before)
  })

  it('an old link (unknown inviter) still saves the dancer', async () => {
    const c = createFakeClient({ newUser: true })
    const res = await finishOnboarding(c, draft({ from: 'nobody_here' }))
    expect(res.friend).toBeUndefined()
    expect(await c.me()).not.toBeNull()
  })

  it('adds the scanned event', async () => {
    const c = createFakeClient({ newUser: true })
    const res = await finishOnboarding(c, draft({ event: 'BOPNIGHT' }))
    expect(res.eventId).toBe('ev_bop')
  })

  it('a server error other than "taken" stops the claim', async () => {
    const c = createFakeClient({ newUser: true })
    c.claimHandle = async () => { throw new DataError('internal', 'down') }
    await expect(finishOnboarding(c, draft())).rejects.toThrow('down')
  })

  it('goes to the inviter’s tour, else the scanned event, else a starter studio', () => {
    expect(afterSave({ from: 'maya' })).toBe('/start/visit?from=maya')
    expect(afterSave({ event: 'BOPNIGHT' })).toBe('/e/code/BOPNIGHT')
    expect(afterSave({})).toBe('/start/visit')
  })
})

describe('starter item', () => {
  it('uses the unfurl for links, and keeps the link when unfurl fails', async () => {
    const c = createFakeClient({ newUser: true })
    c.unfurl = async (url) => ({ provider: 'youtube', type: 'video', title: 'Rio’s anchor', thumb: null, durationSec: 200, embedUrl: null, url })
    expect(await starterItem(c, { type: 'video', url: 'https://youtu.be/x' })).toMatchObject({ provider: 'youtube', title: 'Rio’s anchor', durationSec: 200, inStudio: true })
    c.unfurl = async () => { throw new Error('no') }
    expect(await starterItem(c, { type: 'song', url: 'https://example.com/s' })).toMatchObject({ type: 'song', title: 'My song', url: 'https://example.com/s' })
    expect(await starterItem(c, { type: 'video', url: ' ' })).toBeNull()
  })
  it('is ready only when complete', () => {
    expect(shareReady(undefined)).toBe(false)
    expect(shareReady({ type: 'video', url: 'youtube' })).toBe(false)
    expect(shareReady({ type: 'video', url: 'https://youtu.be/x' })).toBe(true)
    expect(shareReady({ type: 'note', text: '  ' })).toBe(false)
  })
})

describe('the draft', () => {
  beforeEach(() => {
    localStorage.clear()
    _resetDraftCache()
  })
  it('survives a reload (the trip out to an email link)', () => {
    writeDraft({ from: 'maya', name: 'Sam', email: 'sam@example.test' })
    _resetDraftCache()
    expect(readDraft()).toMatchObject({ from: 'maya', name: 'Sam', email: 'sam@example.test', role: 'both' })
    writeDraft({ email: undefined })
    expect('email' in readDraft()).toBe(false)
    expect(resetDraft({ from: 'maya' })).toEqual({ ...DEFAULT_DRAFT, from: 'maya' })
  })
})

describe('studio helpers', () => {
  it('preview and tour pick the right slots', () => {
    expect(previewItems({ displayName: 'Maya', counts: { video: 1, song: 0, playlist: 2, note: 0, drill: 0 } })).toEqual({
      video: { title: 'Maya’s video' }, song: { title: 'Maya’s music' },
    })
    const base = { owner: { kind: 'user' as const, id: 'u' }, tags: [], visibility: 'friends' as const, createdAt: SEED.now }
    const items = [
      { ...base, id: 'n', type: 'note' as const, title: 'n', inStudio: true },
      { ...base, id: 'v', type: 'video' as const, title: 'v', inStudio: true },
    ]
    expect(tourTarget(items)).toEqual({ slot: 'video', id: 'v' })
    expect(tourTarget([])).toBeNull()
  })
})

describe('scan codes', () => {
  it('reads dance-card and poster links from any host', () => {
    expect(parseScan('https://8bitwcs.com/u/maya')).toEqual({ kind: 'user', handle: 'maya' })
    expect(parseScan('http://127.0.0.1:4492/u/Maya/')).toEqual({ kind: 'user', handle: 'maya' })
    expect(parseScan('8bitwcs.com/u/maya')).toEqual({ kind: 'user', handle: 'maya' })
    expect(parseScan('https://8bitwcs.com/e/code/bopnight')).toEqual({ kind: 'event', code: 'BOPNIGHT' })
    expect(parseScan('/e/code/BOPNIGHT?x=1')).toEqual({ kind: 'event', code: 'BOPNIGHT' })
  })
  it('reads typed codes', () => {
    expect(parseScan('@Maya')).toEqual({ kind: 'user', handle: 'maya' })
    expect(parseScan('coach_rio')).toEqual({ kind: 'user', handle: 'coach_rio' })
    expect(parseScan('BOPNIGHT')).toEqual({ kind: 'either', handle: 'bopnight', code: 'BOPNIGHT' })
    expect(parseScan('AB1')).toEqual({ kind: 'user', handle: 'ab1' })
  })
  it('refuses anything else', () => {
    for (const s of ['', 'https://example.com/', 'https://8bitwcs.com/u/x', 'hello world!', 'javascript:alert(1)']) expect(parseScan(s)).toBeNull()
  })
})

/** A QR code drawn as RGBA pixels, `scale` pixels a module. */
function render(text: string, scale = 4) {
  const { modules } = create(text, { errorCorrectionLevel: 'M' })
  const q = 4
  const n = modules.size + q * 2
  const w = n * scale
  const data = new Uint8ClampedArray(w * w * 4).fill(255)
  for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) {
    if (!modules.get(y, x)) continue
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const i = (((y + q) * scale + dy) * w + (x + q) * scale + dx) * 4
      data[i] = data[i + 1] = data[i + 2] = 0
    }
  }
  return { data, width: w, height: w }
}

describe('QR codes', () => {
  it('the card QR holds profileUrl, and zxing (the scanner fallback) reads it back', async () => {
    const link = cardLink('sam_rivera')
    expect(link).toBe('https://8bitwcs.com/u/sam_rivera')
    expect(await decodeFrame(render(link))).toBe(link)
    expect(parseScan((await decodeFrame(render(link)))!)).toEqual({ kind: 'user', handle: 'sam_rivera' })
  })
  it('a blank frame reads as nothing', async () => {
    expect(await decodeFrame({ data: new Uint8ClampedArray(64 * 64 * 4).fill(255), width: 64, height: 64 })).toBeNull()
  })
  it('the pixel path has a quiet zone and only whole modules', () => {
    const { d, size } = qrPath('https://8bitwcs.com/u/maya')
    expect(size).toBe(create('https://8bitwcs.com/u/maya', { errorCorrectionLevel: 'M' }).modules.size + 8)
    expect(d).toMatch(/^(M\d+ \d+h\d+v1h-\d+z)+$/)
  })
})

describe('sharing the dance card', () => {
  const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])], 'c.png', { type: 'image/png' })
  const html = new File(['<!doctype html><html>'], 'c.png', { type: 'image/png' })

  it('shares the PNG with the link when the phone can', async () => {
    const share = vi.fn(async () => {})
    expect(await shareMyCard('maya', { share, canShare: () => true, picture: async () => png })).toBe('shared')
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://8bitwcs.com/u/maya', files: [png] }))
  })
  it('shares just the link when the picture is missing or not a PNG', async () => {
    const share = vi.fn(async () => {})
    expect(await shareMyCard('maya', { share, canShare: () => true, picture: async () => html })).toBe('shared-link')
    expect(share).toHaveBeenCalledWith({ title: '8 Bit WCS', text: 'Add me on 8 Bit WCS', url: 'https://8bitwcs.com/u/maya' })
  })
  it('copies the link with no share sheet, or when sharing is refused', async () => {
    const copy = vi.fn(async () => {})
    expect(await shareMyCard('maya', { copy, picture: async () => undefined })).toBe('copied')
    expect(copy).toHaveBeenCalledWith('https://8bitwcs.com/u/maya')
    const refuse = async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }) }
    expect(await shareMyCard('maya', { share: refuse, copy })).toBe('copied')
  })
  it('a cancelled share sheet is just cancelled', async () => {
    const abort = async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }) }
    expect(await shareMyCard('maya', { share: abort })).toBe('cancelled')
    expect(await shareMyCard('maya', {})).toBe('failed')
  })
  it('sniffs PNGs by their bytes', async () => {
    expect(await isPng(png)).toBe(true)
    expect(await isPng(html)).toBe(false)
  })
})
