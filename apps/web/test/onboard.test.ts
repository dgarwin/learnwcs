// WS-ONBOARD unit tests: handles, the save step's work against the fake
// client, scan parsing, QR round trips and dance-card sharing.
import { friendshipId, SEED } from '@8bit/shared'
import { create } from 'qrcode'
import { beforeEach, describe, expect, it } from 'vitest'
import { DataError } from '../src/data/client.ts'
import { createFakeClient } from '../src/data/fake.ts'
import { DEFAULT_DRAFT, _resetDraftCache, readDraft, resetDraft, writeDraft, type Draft } from '../src/features/onboarding/draft.ts'
import { afterSave, finishOnboarding, handleBase, handleCandidates, starterItem } from '../src/features/onboarding/finish.ts'
import { previewShelf, randomDancerName, shareReady, tourTarget } from '../src/features/onboarding/helpers.ts'
import { decodeFrame } from '../src/features/scan/decode.ts'
import { parseScan } from '../src/features/scan/parse.ts'
import { qrPath } from '../src/features/share/qr.ts'
import { cardLink } from '../src/features/share/shareCard.ts'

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
    const d = draft({ share: { title: 'Bring water shoes', text: 'Then dance' } })
    const first = await finishOnboarding(c, d)
    expect(first.item).toMatchObject({ type: 'drill', title: 'Bring water shoes' })
    expect(await c.item(first.item!.id)).toMatchObject({ text: 'Then dance', durationSec: 60, inStudio: true })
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
    // Nobody brought them: Train, and the tutorial (not a coach's studio).
    expect(afterSave({})).toBe('/train')
  })
})

describe('starter item', () => {
  it('is a one-minute drill in the studio, or nothing without a name', () => {
    expect(starterItem({ title: ' Anchor triples ', text: 'Count 5&6' })).toMatchObject({ type: 'drill', title: 'Anchor triples', text: 'Count 5&6', durationSec: 60, inStudio: true })
    expect(starterItem({ title: ' ', text: 'words' })).toBeNull()
  })
  it('is ready only when complete', () => {
    expect(shareReady(undefined)).toBe(false)
    expect(shareReady({ text: 'no name' })).toBe(false)
    expect(shareReady({ title: '  ' })).toBe(false)
    expect(shareReady({ title: 'Anchors' })).toBe(true)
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
  it('the preview shelf and the tour pick what’s public', () => {
    expect(previewShelf({ counts: { drill: 2 } })).toEqual(['drill', 'drill'])
    expect(previewShelf({ counts: { drill: 0 } })).toEqual([])
    const base = { owner: { kind: 'user' as const, id: 'u' }, tags: [], visibility: 'public' as const, createdAt: SEED.now }
    const items = [
      { ...base, id: 'n', type: 'note' as const, title: 'n', inStudio: true },
      { ...base, id: 'd', type: 'drill' as const, title: 'd', inStudio: true },
    ]
    expect(tourTarget(items)).toEqual({ slot: 'drill', id: 'd' })
    const circuit = { id: 'c', owner: base.owner, name: 'c', steps: [], published: true, visibility: 'public' as const, totalSec: 0, createdAt: SEED.now }
    expect(tourTarget([items[0]], [circuit])).toEqual({ slot: 'circuit', id: 'c' })
    expect(tourTarget([])).toBeNull()
  })
})

describe('scan codes', () => {
  it('reads dance-card and poster links from any host', () => {
    expect(parseScan('https://trainwcs.com/u/maya')).toEqual({ kind: 'user', handle: 'maya' })
    expect(parseScan('http://127.0.0.1:4492/u/Maya/')).toEqual({ kind: 'user', handle: 'maya' })
    expect(parseScan('trainwcs.com/u/maya')).toEqual({ kind: 'user', handle: 'maya' })
    expect(parseScan('https://trainwcs.com/e/code/bopnight')).toEqual({ kind: 'event', code: 'BOPNIGHT' })
    expect(parseScan('/e/code/BOPNIGHT?x=1')).toEqual({ kind: 'event', code: 'BOPNIGHT' })
  })
  it('reads typed codes', () => {
    expect(parseScan('@Maya')).toEqual({ kind: 'user', handle: 'maya' })
    expect(parseScan('coach_rio')).toEqual({ kind: 'user', handle: 'coach_rio' })
    expect(parseScan('BOPNIGHT')).toEqual({ kind: 'either', handle: 'bopnight', code: 'BOPNIGHT' })
    expect(parseScan('AB1')).toEqual({ kind: 'user', handle: 'ab1' })
  })
  it('refuses anything else', () => {
    for (const s of ['', 'https://example.com/', 'https://trainwcs.com/u/x', 'hello world!', 'javascript:alert(1)']) expect(parseScan(s)).toBeNull()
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
    expect(link).toBe('https://trainwcs.com/u/sam_rivera')
    expect(await decodeFrame(render(link))).toBe(link)
    expect(parseScan((await decodeFrame(render(link)))!)).toEqual({ kind: 'user', handle: 'sam_rivera' })
  })
  it('a blank frame reads as nothing', async () => {
    expect(await decodeFrame({ data: new Uint8ClampedArray(64 * 64 * 4).fill(255), width: 64, height: 64 })).toBeNull()
  })
  it('the pixel path has a quiet zone and only whole modules', () => {
    const { d, size } = qrPath('https://trainwcs.com/u/maya')
    expect(size).toBe(create('https://trainwcs.com/u/maya', { errorCorrectionLevel: 'M' }).modules.size + 8)
    expect(d).toMatch(/^(M\d+ \d+h\d+v1h-\d+z)+$/)
  })
})


describe('a dancer name to start with', () => {
  it('is two words from the lists, like Smooth Anchor', () => {
    expect(randomDancerName(() => 0)).toBe('Smooth Anchor')
    expect(randomDancerName(() => 0.999)).toBe('Nimble Turn')
    for (let i = 0; i < 50; i++) expect(randomDancerName().length).toBeLessThanOrEqual(40)
  })
})
