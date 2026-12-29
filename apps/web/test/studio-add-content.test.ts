// WS-STUDIO: the add-drill form's pure logic (S20): validation against the
// shared ItemDoc rules and tags. Plus the studio slot fill and the share fallback.
import { describe, expect, it, vi } from 'vitest'
import { ItemDoc, SEED } from '@8bit/shared'
import type { WithId } from '@8bit/shared'
import {
  addTag, emptyForm, formFromItem, normalizeTag, validateForm,
  type AddContentForm,
} from '../src/features/library/addContentForm.ts'
import { humanDuration, itemMeta, possessive } from '../src/features/content/format.ts'
import { shareLink } from '../src/features/content/share.ts'
import { studioShelf } from '../src/features/studio/slots.ts'
import { swatches } from '../src/features/studio/look.ts'

/** A made-up video id: tests never point at a real video. */
const VIDEO = 'https://youtu.be/TESTVIDEO01'
const form = (over: Partial<AddContentForm> = {}): AddContentForm => ({ ...emptyForm(), video: VIDEO, ...over })

/** The input a valid form gives must parse as a full ItemDoc once owner and createdAt are added. */
function expectValidDoc(f: AddContentForm) {
  const v = validateForm(f)
  expect(v.ok, JSON.stringify(v)).toBe(true)
  if (!v.ok) return
  expect(ItemDoc.safeParse({ ...v.input, owner: { kind: 'user', id: 'u_me' }, createdAt: SEED.now }).success).toBe(true)
  return v.input
}

describe('validateForm', () => {
  it('always makes a drill, and gives a valid ItemDoc', () => {
    const input = expectValidDoc(form({ title: '  Anchor  ', text: ' Breathe on 5. ', tags: ['anchor'] }))
    expect(input).toEqual({
      type: 'drill', url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube', title: 'Anchor', text: 'Breathe on 5.', tags: ['anchor'], inStudio: false, visibility: 'private',
    })
  })

  it('Make public: on is anyone (and the shelf); off, the default, is only you', () => {
    expect(expectValidDoc(form({ title: 'T', isPublic: true }))).toMatchObject({ visibility: 'public', inStudio: true })
    expect(expectValidDoc(form({ title: 'T' }))).toMatchObject({ visibility: 'private', inStudio: false })
  })

  it('Show in Discover: only when public, off by default, and kept through an edit', () => {
    expect(expectValidDoc(form({ title: 'T', isPublic: true }))).not.toHaveProperty('discover')
    expect(expectValidDoc(form({ title: 'T', isPublic: true, discover: true }))).toMatchObject({ visibility: 'public', discover: true })
    // Private: never in Discover.
    expect(expectValidDoc(form({ title: 'T', discover: true }))).not.toHaveProperty('discover')
    expect(formFromItem({ ...SEED.items.it_rio_anchor }).discover).toBe(true)
    expect(formFromItem({ ...SEED.items.it_me_frame }).discover).toBe(false)
  })

  it('needs a name of 1 to 100 characters', () => {
    expect(validateForm(form({ title: '   ' }))).toMatchObject({ ok: false, errors: { title: 'Give it a name.' } })
    expect(validateForm(form({ title: 'x'.repeat(101) }))).toMatchObject({ ok: false, errors: { title: expect.any(String) } })
    expectValidDoc(form({ title: 'x'.repeat(100) }))
  })

  it('the how-to is optional, at most 2000 characters', () => {
    expect(expectValidDoc(form({ title: 'T', text: '' }))?.text).toBeUndefined()
    expect(validateForm(form({ title: 'T', text: 'x'.repeat(2001) }))).toMatchObject({ ok: false, errors: { text: expect.any(String) } })
  })

  it('asks for no length: drills are counted, not timed', () => {
    expect(expectValidDoc(form({ title: 'T', duration: '' }))?.durationSec).toBeUndefined()
  })

  it('the shared schema has the final say on tags', () => {
    const r = validateForm(form({ title: 'T', tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }))
    expect(r).toMatchObject({ ok: false, errors: { tags: expect.any(String) } })
  })

  it('a link is optional; any https web link is saved, tidy, with where it is from', () => {
    const none = expectValidDoc(form({ title: 'T', video: '  ' }))
    expect(none).not.toHaveProperty('url')
    expect(none).not.toHaveProperty('provider')
    expect(validateForm(form({ title: 'T', video: 'not a link' }))).toMatchObject({ ok: false, errors: { video: expect.stringContaining('isn’t a web link') } })
    expect(expectValidDoc(form({ title: 'T', video: 'https://vimeo.com/123456' }))).toMatchObject({ url: 'https://vimeo.com/123456', provider: 'vimeo' })
    expect(expectValidDoc(form({ title: 'T', video: 'https://photos.app.goo.gl/AbCdEf123' }))).toMatchObject({ provider: 'photos' })
    expect(expectValidDoc(form({ title: 'T', video: 'wcs.example.com/notes' }))).toMatchObject({ url: 'https://wcs.example.com/notes', provider: 'web' })
    expect(expectValidDoc(form({ title: 'T', video: ' youtu.be/TESTVIDEO01?si=track ' }))).toMatchObject({ url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube' })
    expect(expectValidDoc(form({ title: 'T', video: 'https://www.instagram.com/someone/reel/Cabc123/?igsh=x' }))).toMatchObject({ url: 'https://www.instagram.com/reel/Cabc123/', provider: 'instagram' })
  })

  it('round-trips an existing drill through the edit form', () => {
    for (const [id, seeded] of Object.entries(SEED.items).filter(([, i]) => i.owner.kind === 'user' && i.type === 'drill')) {
      const it = { ...seeded, url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube' as const }
      const input = expectValidDoc(formFromItem({ ...it, id } as WithId<ItemDoc>))
      const { owner: _o, createdAt: _c, ...expected } = it
      expect(input).toEqual(expected)
    }
  })
})

describe('tags', () => {
  it('tags are lowercase, without #, deduped, at most 10 of 24 characters', () => {
    expect(normalizeTag('  #Sugar Push ')).toBe('sugar-push')
    expect(normalizeTag('x'.repeat(30))).toHaveLength(24)
    expect(addTag(['anchor'], '#Anchor')).toEqual({ tags: ['anchor'] })
    expect(addTag([], '   ')).toEqual({ tags: [] })
    const ten = Array.from({ length: 10 }, (_, i) => `t${i}`)
    expect(addTag(ten, 'one-more')).toEqual({ tags: ten, error: 'Up to 10 tags.' })
  })
})

describe('studio helpers', () => {
  it('the shelf has a book per public collection, then a drill per public drill, newest first', () => {
    const items = Object.entries(SEED.items).map(([id, it]) => ({ ...it, id }))
    const circuits = Object.entries(SEED.circuits).map(([id, c]) => ({ ...c, id }))
    const maya = items.filter((i) => i.owner.id === 'u_maya')
    const mayaC = circuits.filter((c) => c.owner.id === 'u_maya')
    expect(studioShelf(maya, mayaC).map((s) => [s.award, s.id])).toEqual([
      ['book', 'ci_maya_anchors'], ['drill', 'it_maya_stretch'], ['drill', 'it_maya_bop'],
    ])
    // Private ones (and older 'friends' ones) stay off it.
    expect(studioShelf(maya.map((i) => ({ ...i, visibility: 'private' as const })), mayaC.map((c) => ({ ...c, visibility: 'private' as const })))).toEqual([])
    expect(studioShelf(maya.map((i) => ({ ...i, visibility: 'friends' as const })))).toEqual([])
    // A collection published before there was public or private: private.
    expect(studioShelf([], mayaC.map(({ visibility: _v, ...c }) => c))).toEqual([])
    const newer = [...maya, { ...maya[0], id: 'it_new', title: 'Newer', createdAt: '2026-12-14T23:00:00.000Z' }]
    expect(studioShelf(newer)[0]).toMatchObject({ id: 'it_new', title: 'Newer' })
    // A video saved before videos were removed never shows.
    expect(studioShelf([{ ...maya[0], id: 'v', type: 'video' as const }])).toEqual([])
  })

  it('formats durations, metas and names', () => {
    expect(humanDuration(45)).toBe('45 s')
    expect(humanDuration(212)).toBe('4 min')
    expect(humanDuration(3900)).toBe('1 h 5 min')
    expect(humanDuration(0)).toBeNull()
    expect(itemMeta({ durationSec: 240 })).toBe('Drill · 4 min')
    expect(itemMeta({})).toBe('Drill')
    expect(possessive('Maya')).toBe('Maya’s')
    expect(possessive('Coach Wes')).toBe('Coach Wes’')
  })

  it('keeps an off-palette colour as a swatch', () => {
    expect(swatches('hair', '#123456')[0]).toBe('#123456')
    expect(swatches('hair', '#1D130E')).toHaveLength(6)
  })
})

describe('shareLink', () => {
  const data = { title: 'T', url: 'https://trainwcs.com/c/x' }
  it('uses the share sheet when there is one', async () => {
    const share = vi.fn(async () => {})
    expect(await shareLink(data, { share })).toBe('shared')
    expect(share).toHaveBeenCalledWith(data)
  })
  it('says nothing when the person closes the sheet', async () => {
    const abort = Object.assign(new Error('x'), { name: 'AbortError' })
    expect(await shareLink(data, { share: () => Promise.reject(abort), writeText: vi.fn() })).toBe('cancelled')
  })
  it('falls back to copying the link', async () => {
    const writeText = vi.fn(async () => {})
    expect(await shareLink(data, { writeText })).toBe('copied')
    expect(writeText).toHaveBeenCalledWith(data.url)
    expect(await shareLink(data, { share: () => Promise.reject(new Error('NotAllowed')), writeText })).toBe('copied')
    expect(await shareLink(data, {})).toBe('failed')
  })
})
