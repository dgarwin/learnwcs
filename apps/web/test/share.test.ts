import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  boardImageUrl, cardImageUrl, eventImageUrl, eventLink, prefetchCard, profileLink, shareBoard, shareCard, studioImageUrl,
} from '../src/share/index.ts'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

describe('share URL builders', () => {
  it('build same-origin og picture URLs and public links', () => {
    expect(cardImageUrl('Maya')).toBe('/img/card/maya.png?size=story')
    expect(cardImageUrl('maya', 'link')).toBe('/img/card/maya.png?size=link')
    expect(studioImageUrl('u_maya')).toBe('/img/studio/u_maya.png?size=story')
    expect(eventImageUrl('ev_bop')).toBe('/img/event/ev_bop.png?size=link')
    expect(boardImageUrl('global')).toBe('/img/board/global.png?size=story')
    expect(boardImageUrl('scene:dc', { size: 'link' })).toBe('/img/board/scene%3Adc.png?size=link')
    expect(boardImageUrl('friends', { uid: 'u_me' })).toBe('/img/board/friends-u_me.png?size=story')
    expect(() => boardImageUrl('friends')).toThrow()
    expect(profileLink('Maya')).toBe('https://8bitwcs.com/u/maya')
    expect(eventLink('ev_bop')).toBe('https://8bitwcs.com/e/ev_bop')
  })
})

describe('shareCard', () => {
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
    expect(await shareCard('sam_a')).toBe('shared')
    expect(fetchMock).toHaveBeenCalledWith('/img/card/sam_a.png?size=story')
    const arg = share.mock.calls[0] as unknown as [ShareData]
    expect(arg[0].url).toBe('https://8bitwcs.com/u/sam_a')
    expect(arg[0].files?.[0].name).toBe('8bitwcs-sam_a.png')
    expect(arg[0].files?.[0].type).toBe('image/png')
  })

  it('prefetches once, so the tap reuses the fetched file', async () => {
    Object.assign(navigator, { share: vi.fn(async () => {}), canShare: () => true })
    await prefetchCard('sam_b')
    await shareCard('sam_b')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('falls back to sharing the link when files cannot be shared', async () => {
    const share = vi.fn(async () => {})
    Object.assign(navigator, { share, canShare: () => false })
    expect(await shareCard('sam_c')).toBe('shared-link')
    expect((share.mock.calls[0] as unknown as [ShareData])[0]).toEqual({ title: '8 Bit WCS', text: 'Add me on 8 Bit WCS', url: 'https://8bitwcs.com/u/sam_c' })
  })

  it('reports a cancelled share sheet without downloading', async () => {
    Object.assign(navigator, { share: vi.fn(async () => { throw new DOMException('cancel', 'AbortError') }), canShare: () => true })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    expect(await shareCard('sam_d')).toBe('cancelled')
    expect(click).not.toHaveBeenCalled()
  })

  it('downloads the PNG when there is no share sheet, or the image failed and share is refused', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    expect(await shareCard('sam_e')).toBe('downloaded')
    expect(click).toHaveBeenCalledTimes(1)
    fetchMock.mockImplementation(async () => new Response('nope', { status: 404 }))
    Object.assign(navigator, { share: vi.fn(async () => { throw new DOMException('no', 'NotAllowedError') }) })
    expect(await shareCard('sam_f')).toBe('downloaded')
  })

  it('shareBoard shares the friends board with the crew link', async () => {
    const share = vi.fn(async () => {})
    Object.assign(navigator, { share, canShare: () => true })
    expect(await shareBoard('friends', { uid: 'u_me', handle: 'dani' })).toBe('shared')
    expect(fetchMock).toHaveBeenCalledWith('/img/board/friends-u_me.png?size=story')
    expect((share.mock.calls[0] as unknown as [ShareData])[0].url).toBe('https://8bitwcs.com/u/dani')
  })
})
