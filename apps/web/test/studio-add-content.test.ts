// WS-STUDIO: the add-content form's pure logic (S20): validation against the
// shared ItemDoc rules, the unfurl prefill, tags and links. Plus the studio
// slot fill and the share fallback.
import { describe, expect, it, vi } from 'vitest'
import { ItemDoc, SEED } from '@8bit/shared'
import type { UnfurlResult, WithId } from '@8bit/shared'
import {
  addTag, emptyForm, formFromItem, normalizeLink, normalizeTag, prefillFromUnfurl, toItemInput, validateForm,
  type AddContentForm,
} from '../src/features/library/addContentForm.ts'
import { humanDuration, itemMeta, possessive } from '../src/features/content/format.ts'
import { shareLink } from '../src/features/content/share.ts'
import { studioFill } from '../src/features/studio/slots.ts'
import { swatches } from '../src/features/studio/look.ts'

const form = (over: Partial<AddContentForm> = {}): AddContentForm => ({ ...emptyForm(), ...over })

const YT: UnfurlResult = {
  provider: 'youtube', type: 'video', title: 'Anchor variations', thumb: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
  durationSec: 240, embedUrl: 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ', url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
}

/** The input a valid form gives must parse as a full ItemDoc once owner and createdAt are added. */
function expectValidDoc(f: AddContentForm) {
  const v = validateForm(f)
  expect(v.ok, JSON.stringify(v)).toBe(true)
  if (!v.ok) return
  expect(ItemDoc.safeParse({ ...v.input, owner: { kind: 'user', id: 'u_me' }, createdAt: SEED.now }).success).toBe(true)
  return v.input
}

describe('validateForm', () => {
  it('accepts a video with a link and a title, and gives a valid ItemDoc', () => {
    const input = expectValidDoc(form({ link: 'youtube.com/watch?v=aqz-KE-bpKQ', title: '  Anchor  ', tags: ['anchor'] }))
    expect(input).toEqual({
      type: 'video', url: 'https://youtube.com/watch?v=aqz-KE-bpKQ', title: 'Anchor', tags: ['anchor'], inStudio: true, visibility: 'friends',
    })
  })

  it('needs a title of 1 to 100 characters', () => {
    expect(validateForm(form({ link: 'https://x.com/a', title: '   ' }))).toMatchObject({ ok: false, errors: { title: 'Give it a title.' } })
    expect(validateForm(form({ link: 'https://x.com/a', title: 'x'.repeat(101) }))).toMatchObject({ ok: false, errors: { title: expect.any(String) } })
    expectValidDoc(form({ link: 'https://x.com/a', title: 'x'.repeat(100) }))
  })

  it('needs a link for videos, songs and playlists, but not notes or drills', () => {
    for (const type of ['video', 'song', 'playlist'] as const) {
      expect(validateForm(form({ type, title: 'T' }))).toMatchObject({ ok: false, errors: { link: expect.stringContaining(type) } })
    }
    expectValidDoc(form({ type: 'note', title: 'T', text: 'Breathe on 5.' }))
    expectValidDoc(form({ type: 'drill', title: 'T', duration: '1' }))
  })

  it('refuses links that are not http(s)', () => {
    expect(validateForm(form({ link: 'javascript:alert(1)', title: 'T' }))).toMatchObject({ ok: false, errors: { link: expect.any(String) } })
    expect(validateForm(form({ type: 'note', link: 'not a link', title: 'T', text: 'x' }))).toMatchObject({ ok: false, errors: { link: expect.any(String) } })
  })

  it('a note needs words, at most 2000 characters', () => {
    expect(validateForm(form({ type: 'note', title: 'T' }))).toMatchObject({ ok: false, errors: { text: expect.any(String) } })
    expect(validateForm(form({ type: 'note', title: 'T', text: 'x'.repeat(2001) }))).toMatchObject({ ok: false, errors: { text: expect.any(String) } })
  })

  it('a drill needs a length in minutes, between 0.1 and 60', () => {
    expect(validateForm(form({ type: 'drill', title: 'T' }))).toMatchObject({ ok: false, errors: { duration: expect.any(String) } })
    expect(validateForm(form({ type: 'drill', title: 'T', duration: '1:30' }))).toMatchObject({ ok: false, errors: { duration: expect.any(String) } })
    expect(validateForm(form({ type: 'drill', title: 'T', duration: '0.05' }))).toMatchObject({ ok: false, errors: { duration: expect.any(String) } })
    expect(validateForm(form({ type: 'drill', title: 'T', duration: '61' }))).toMatchObject({ ok: false, errors: { duration: expect.any(String) } })
    expect(expectValidDoc(form({ type: 'drill', title: 'T', duration: '1.5' }))?.durationSec).toBe(90)
    expect(expectValidDoc(form({ type: 'drill', title: 'T', duration: '60' }))?.durationSec).toBe(3600)
  })

  it('the shared schema has the final say on tags', () => {
    const r = validateForm(form({ type: 'note', title: 'T', text: 'x', tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }))
    expect(r).toMatchObject({ ok: false, errors: { tags: expect.any(String) } })
  })

  it('round-trips an existing item through the edit form', () => {
    for (const [id, it] of Object.entries(SEED.items).filter(([, i]) => i.owner.kind === 'user')) {
      const input = expectValidDoc(formFromItem({ ...it, id } as WithId<ItemDoc>))
      const { owner: _o, createdAt: _c, ...expected } = it
      expect(input).toEqual(expected)
    }
  })
})

describe('prefillFromUnfurl', () => {
  it('fills title, type, provider, thumb, duration and the canonical link', () => {
    const f = prefillFromUnfurl(form({ type: 'song', link: 'youtu.be/aqz-KE-bpKQ' }), YT)
    expect(f).toMatchObject({
      type: 'video', title: 'Anchor variations', provider: 'youtube', thumb: YT.thumb, duration: '4', link: YT.url,
    })
    expect(toItemInput(f)).toMatchObject({ url: YT.url, provider: 'youtube', thumb: YT.thumb, durationSec: 240 })
  })

  it('never overwrites what the person chose or typed', () => {
    const f = prefillFromUnfurl(
      form({ type: 'drill', title: 'My drill', duration: '30', touched: { type: true, title: true, duration: true } }),
      YT,
    )
    expect(f).toMatchObject({ type: 'drill', title: 'My drill', duration: '30', provider: 'youtube' })
  })

  it('handles a bare result: no thumb, no duration, a long title', () => {
    const f = prefillFromUnfurl(form(), { ...YT, provider: 'web', type: 'note', title: 'x'.repeat(150), thumb: null, durationSec: null })
    expect(f.thumb).toBeUndefined()
    expect(f.duration).toBe('')
    expect(f.title).toHaveLength(100)
    expect(f.type).toBe('note')
  })
})

describe('links and tags', () => {
  it('normalizeLink adds https and refuses non-web links', () => {
    expect(normalizeLink('youtube.com/watch?v=1')).toBe('https://youtube.com/watch?v=1')
    expect(normalizeLink(' http://a.b/c ')).toBe('http://a.b/c')
    expect(normalizeLink('ftp://a.b/c')).toBeNull()
    expect(normalizeLink('javascript:alert(1)')).toBeNull()
    expect(normalizeLink('hello')).toBeNull()
    expect(normalizeLink('')).toBeNull()
  })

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
  it('fills each slot with the newest item shown in the studio; playlists share the record player', () => {
    const items = Object.entries(SEED.items).map(([id, it]) => ({ ...it, id }))
    const maya = items.filter((i) => i.owner.id === 'u_maya')
    expect(studioFill(maya).ids).toEqual({ video: 'it_maya_video', song: 'it_maya_song', note: 'it_maya_note' })
    const wren = items.filter((i) => i.owner.id === 'u_wren')
    expect(studioFill(wren).ids).toEqual({ drill: 'it_wren_walk', song: 'it_wren_playlist' })
    const hidden = maya.map((i) => (i.id === 'it_maya_video' ? { ...i, inStudio: false } : i))
    expect(studioFill(hidden).items.video).toBeUndefined()
    const newer = [...maya, { ...maya[0], id: 'it_new', title: 'Newer', createdAt: '2026-12-14T23:00:00.000Z' }]
    expect(studioFill(newer).items.video).toEqual({ title: 'Newer' })
  })

  it('formats durations, metas and names', () => {
    expect(humanDuration(45)).toBe('45 s')
    expect(humanDuration(212)).toBe('4 min')
    expect(humanDuration(3900)).toBe('1 h 5 min')
    expect(humanDuration(0)).toBeNull()
    expect(itemMeta({ type: 'video', durationSec: 240 })).toBe('Video · 4 min')
    expect(itemMeta({ type: 'note' })).toBe('Note')
    expect(possessive('Maya')).toBe('Maya’s')
    expect(possessive('Coach Wes')).toBe('Coach Wes’')
  })

  it('keeps an off-palette colour as a swatch', () => {
    expect(swatches('hair', '#123456')[0]).toBe('#123456')
    expect(swatches('hair', '#1D130E')).toHaveLength(6)
  })
})

describe('shareLink', () => {
  const data = { title: 'T', url: 'https://8bitwcs.com/c/x' }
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
