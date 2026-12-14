// The web player derives embed URLs with its own copy of the parser
// (apps/web/src/media/embed.ts). It must agree with the server on every link.
import { describe, expect, it } from 'vitest'
import * as web from '../../../../apps/web/src/media/embed.ts'
import * as server from '../../src/unfurl/providers.ts'

const LINKS = [
  'https://www.youtube.com/watch?v=aB3dE5fG7hJ&t=42s',
  'https://youtu.be/aB3dE5fG7hJ?si=x',
  'https://m.youtube.com/watch?v=aB3dE5fG7hJ',
  'https://youtube.com/shorts/Zx9_Yw8-Vu7?feature=share',
  'https://www.youtube.com/embed/aB3dE5fG7hJ',
  'https://www.youtube.com/live/aB3dE5fG7hJ',
  'https://www.youtube.com/watch?v=bad',
  'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=1',
  'https://open.spotify.com/intl-de/album/1DFixLWuPkv3KT3TnV35m3',
  'https://open.spotify.com/playlist/5pRaCt1ceWcsPlAyL1st90',
  'https://open.spotify.com/episode/0Ep1s0de0Ep1s0de0Ep1s0',
  'https://open.spotify.com/embed/show/5pRaCt1ceWcsPlAyL1st90',
  'https://open.spotify.com/toString/4uLU6hMCjMI75M1A2tKUQC',
  'https://music.apple.com/us/song/blues-walk/1440818839',
  'https://music.apple.com/gb/album/groove-sessions/1440818000?i=1440818839&uo=4',
  'https://music.apple.com/us/playlist/wcs/pl.u-AbCdEfGh',
  'https://music.apple.com/us/music-video/x/1440818777',
  'https://music.apple.com/us/artist/x/1',
  'https://www.instagram.com/p/C0d3Ab12xyz/',
  'https://www.instagram.com/maya.dances/reel/C0d3Ab12xyz/',
  'https://example.com/page?utm_source=x&id=1#frag',
]

describe('web embed.ts matches the server parser', () => {
  it.each(LINKS)('%s', (url) => {
    const u = new URL(url)
    expect(web.matchProvider(u)).toEqual(server.matchProvider(u))
    expect(web.normalizeUrl(u).href).toBe(server.normalizeUrl(u).href)
    expect(web.embedUrlFor(url)).toBe(server.matchProvider(u)?.embedUrl ?? null)
  })

  it('handles missing and malformed links', () => {
    expect(web.embedUrlFor(undefined)).toBeNull()
    expect(web.embedUrlFor('not a url')).toBeNull()
    expect(web.matchUrl(undefined)).toBeNull()
    expect(web.matchUrl('::')).toBeNull()
    expect(web.matchUrl('https://youtu.be/aB3dE5fG7hJ')?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/aB3dE5fG7hJ')
    expect(web.formatDuration(90)).toBe('1:30')
    expect(web.formatDuration(5)).toBe('0:05')
  })
})
