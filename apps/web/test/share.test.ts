import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  boardImageUrl, boardRequest, cardImageUrl, cardRequest, eventImageUrl, eventLink, isPng, prefetchCard, profileLink,
  savePicture, sharePicture, studioImageUrl, studioRequest,
} from '../src/share/index.ts'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])

describe('share URL builders', () => {
  it('build same-origin og picture URLs and public links', () => {
    expect(cardImageUrl('Maya')).toBe('/img/card/maya.png?size=story')
    expect(cardImageUrl('maya', 'link')).toBe('/img/card/maya.png?size=link')
    expect(studioImageUrl('Maya')).toBe('/img/studio/maya.png?size=story')
    expect(eventImageUrl('ev_bop')).toBe('/img/event/ev_bop.png?size=link')
    expect(boardImageUrl('global')).toBe('/img/board/global.png?size=story')
    expect(boardImageUrl('scene:dc', { size: 'link' })).toBe('/img/board/scene%3Adc.png?size=link')
    expect(boardImageUrl('friends', { uid: 'u_me' })).toBe('/img/board/friends-u_me.png?size=story')
    expect(() => boardImageUrl('friends')).toThrow()
    expect(profileLink('Maya')).toBe('https://trainwcs.com/u/maya')
    expect(eventLink('ev_bop')).toBe('https://trainwcs.com/e/ev_bop')
  })
})

describe('sharePicture and savePicture (every share screen)', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    fetchMock = vi.fn(async () => new Response(PNG, { status: 200, headers: { 'content-type': 'image/png' } }))
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    Reflect.deleteProperty(navigator, 'share')
    Reflect.deleteProperty(navigator, 'canShare')
  })

  it('shares the story PNG with the link when files can be shared', async () => {
    const share = vi.fn(async () => {})
    Object.assign(navigator, { share, canShare: () => true })
    expect(await sharePicture(cardRequest('sam_a'))).toBe('shared')
    expect(fetchMock).toHaveBeenCalledWith('/img/card/sam_a.png?size=story')
    const arg = share.mock.calls[0] as unknown as [ShareData]
    expect(arg[0].url).toBe('https://trainwcs.com/u/sam_a')
    expect(arg[0].files?.[0].name).toBe('wcstrainer-sam_a.png')
    expect(arg[0].files?.[0].type).toBe('image/png')
  })

  it('prefetches once, so the tap reuses the fetched file', async () => {
    Object.assign(navigator, { share: vi.fn(async () => {}), canShare: () => true })
    await prefetchCard('sam_b')
    await sharePicture(cardRequest('sam_b'))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('shares just the link when files can’t be shared, or the picture isn’t a PNG', async () => {
    const share = vi.fn(async () => {})
    Object.assign(navigator, { share, canShare: () => false })
    expect(await sharePicture(cardRequest('sam_c'))).toBe('shared-link')
    expect((share.mock.calls[0] as unknown as [ShareData])[0]).toEqual({ title: 'WCS Trainer', text: 'Add me on WCS Trainer', url: 'https://trainwcs.com/u/sam_c' })
    const html = new File(['<!doctype html><html>'], 'c.png', { type: 'image/png' })
    expect(await sharePicture(cardRequest('sam_c'), { share, canShare: () => true, picture: async () => html })).toBe('shared-link')
  })

  it('a cancelled sheet is just cancelled: nothing copied or downloaded', async () => {
    const copy = vi.fn(async () => {})
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const abort = vi.fn(async () => { throw new DOMException('cancel', 'AbortError') })
    expect(await sharePicture(cardRequest('sam_d'), { share: abort, canShare: () => true, copy })).toBe('cancelled')
    expect(copy).not.toHaveBeenCalled()
    expect(click).not.toHaveBeenCalled()
  })

  it('copies the link with no share sheet, or when sharing is refused; else it failed', async () => {
    const copy = vi.fn(async () => {})
    expect(await sharePicture(cardRequest('sam_e'), { copy })).toBe('copied')
    expect(copy).toHaveBeenCalledWith('https://trainwcs.com/u/sam_e')
    const refuse = vi.fn(async () => { throw new DOMException('no', 'NotAllowedError') })
    expect(await sharePicture(cardRequest('sam_e'), { share: refuse, canShare: () => true, copy })).toBe('copied')
    expect(await sharePicture(cardRequest('sam_e'), {})).toBe('failed')
  })

  it('boards share with the crew link; a drawn picture (Me) is shared as is', async () => {
    const share = vi.fn(async () => {})
    expect(await sharePicture(boardRequest('friends', { uid: 'u_me', handle: 'dani' }), { share, canShare: () => true })).toBe('shared')
    expect(fetchMock).toHaveBeenCalledWith('/img/board/friends-u_me.png?size=story')
    expect((share.mock.calls[0] as unknown as [ShareData])[0].url).toBe('https://trainwcs.com/u/dani')
    const file = new File([PNG], 'me.png', { type: 'image/png' })
    await sharePicture({ file, url: 'https://trainwcs.com/u/dani', title: 'WCS Trainer', filename: 'me.png' }, { share, canShare: () => true })
    expect((share.mock.calls[1] as unknown as [ShareData])[0].files).toEqual([file])
  })

  it('Save image downloads the picture under its file name', async () => {
    const names: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download) })
    expect(await savePicture(studioRequest('sam_g'))).toBe('downloaded')
    expect(await savePicture(boardRequest('scene:dc'))).toBe('downloaded')
    expect(names).toEqual(['wcstrainer-sam_g-studio.png', 'wcstrainer-board-scene-dc.png'])
  })

  it('sniffs PNGs by their bytes', async () => {
    expect(await isPng(new File([PNG], 'a.png'))).toBe(true)
    expect(await isPng(new File(['<!doctype html>'], 'a.png'))).toBe(false)
  })
})
