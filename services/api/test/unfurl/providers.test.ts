// Gate 1, Integrations: recorded fixtures give the right normalised result.
import { describe, expect, it } from 'vitest'
import { ApiError, UnfurlResult } from '@8bit/shared'
import { fixture, html, jsonRes, setup, spOembed, ytOembed } from './helpers.ts'

async function ok(res: Response) {
  expect(res.status).toBe(200)
  const body = await res.json()
  expect(UnfurlResult.safeParse(body).success).toBe(true)
  return body as UnfurlResult
}

describe('POST /unfurl: providers', () => {
  it('YouTube video (watch URL)', async () => {
    const canonical = 'https://www.youtube.com/watch?v=aB3dE5fG7hJ'
    const t = setup({ [ytOembed(canonical)]: jsonRes(fixture('youtube-video.oembed.json')) })
    const body = await ok(await t.post({ url: 'https://www.youtube.com/watch?v=aB3dE5fG7hJ&t=42s&si=abc123&utm_source=ig' }))
    expect(body).toEqual({
      provider: 'youtube',
      type: 'video',
      title: 'West Coast Swing Basics: The Sugar Push & Left Side Pass',
      thumb: 'https://i.ytimg.com/vi/aB3dE5fG7hJ/hqdefault.jpg',
      durationSec: null,
      embedUrl: 'https://www.youtube-nocookie.com/embed/aB3dE5fG7hJ',
      url: canonical,
    })
    expect(t.calls).toEqual([ytOembed(canonical)])
  })

  it.each([
    'https://youtu.be/aB3dE5fG7hJ?si=XyZ',
    'https://m.youtube.com/watch?v=aB3dE5fG7hJ',
    'https://youtube.com/embed/aB3dE5fG7hJ',
  ])('YouTube variant %s resolves to the same video', async (url) => {
    const canonical = 'https://www.youtube.com/watch?v=aB3dE5fG7hJ'
    const t = setup({ [ytOembed(canonical)]: jsonRes(fixture('youtube-video.oembed.json')) })
    const body = await ok(await t.post({ url }))
    expect(body.embedUrl).toBe('https://www.youtube-nocookie.com/embed/aB3dE5fG7hJ')
    expect(body.url).toBe(canonical)
  })

  it('YouTube short is a video', async () => {
    const canonical = 'https://www.youtube.com/shorts/Zx9_Yw8-Vu7'
    const t = setup({ [ytOembed(canonical)]: jsonRes(fixture('youtube-short.oembed.json')) })
    const body = await ok(await t.post({ url: 'https://youtube.com/shorts/Zx9_Yw8-Vu7?feature=share' }))
    expect(body).toEqual({
      provider: 'youtube',
      type: 'video',
      title: 'Anchor step in 30 seconds #wcs #westcoastswing',
      thumb: 'https://i.ytimg.com/vi/Zx9_Yw8-Vu7/hq2.jpg',
      durationSec: null,
      embedUrl: 'https://www.youtube-nocookie.com/embed/Zx9_Yw8-Vu7',
      url: canonical,
    })
  })

  it('YouTube: a private or missing video is a 400', async () => {
    const canonical = 'https://www.youtube.com/watch?v=aB3dE5fG7hJ'
    const t = setup({ [ytOembed(canonical)]: new Response('Unauthorized', { status: 401 }) })
    const res = await t.post({ url: canonical })
    expect(res.status).toBe(400)
    expect(ApiError.safeParse(await res.json()).success).toBe(true)
  })

  it('YouTube: an oEmbed outage still gives a playable, uncached result', async () => {
    const canonical = 'https://www.youtube.com/watch?v=aB3dE5fG7hJ'
    const t = setup({ [ytOembed(canonical)]: new Response('oops', { status: 503 }) })
    const body = await ok(await t.post({ url: canonical }))
    expect(body.title).toBe('YouTube video')
    expect(body.thumb).toBe('https://i.ytimg.com/vi/aB3dE5fG7hJ/hqdefault.jpg')
    expect(body.embedUrl).toBe('https://www.youtube-nocookie.com/embed/aB3dE5fG7hJ')
    expect(t.cache.store.size).toBe(0)
  })

  it('YouTube: a network failure on a short falls back to "YouTube short"', async () => {
    const t = setup({ [ytOembed('https://www.youtube.com/shorts/Zx9_Yw8-Vu7')]: () => Promise.reject(new Error('ECONNRESET')) })
    const body = await ok(await t.post({ url: 'https://www.youtube.com/shorts/Zx9_Yw8-Vu7' }))
    expect(body.title).toBe('YouTube short')
  })

  it.each([
    ['track', 'song', 'spotify-track.oembed.json', '4uLU6hMCjMI75M1A2tKUQC', 'Blues Walk', 'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02ff9ca10b55ce82ae553c8228'],
    ['album', 'playlist', 'spotify-album.oembed.json', '1DFixLWuPkv3KT3TnV35m3', 'Groove Sessions, Vol. 2', 'https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02a1b2c3d4e5f60718293a4b5c'],
    ['playlist', 'playlist', 'spotify-playlist.oembed.json', '5pRaCt1ceWcsPlAyL1st90', 'WCS Practice 90-100 BPM', 'https://mosaic.scdn.co/300/ab67616d00001e02000000000000000000000001'],
  ])('Spotify %s is a %s', async (kind, type, file, id, title, thumb) => {
    const canonical = `https://open.spotify.com/${kind}/${id}`
    const t = setup({ [spOembed(canonical)]: jsonRes(fixture(file)) })
    const body = await ok(await t.post({ url: `https://open.spotify.com/intl-de/${kind}/${id}?si=a1b2c3d4e5f6` }))
    expect(body).toEqual({ provider: 'spotify', type, title, thumb, durationSec: null, embedUrl: `https://open.spotify.com/embed/${kind}/${id}`, url: canonical })
    expect(t.calls).toEqual([spOembed(canonical)])
  })

  it('Spotify episode is audio (song) with an episode embed', async () => {
    const canonical = 'https://open.spotify.com/episode/0Ep1s0de0Ep1s0de0Ep1s0'
    const t = setup({ [spOembed(canonical)]: jsonRes(JSON.stringify({ title: 'Musicality 101', thumbnail_url: 'https://i.scdn.co/image/ep' })) })
    const body = await ok(await t.post({ url: canonical }))
    expect(body.type).toBe('song')
    expect(body.embedUrl).toBe('https://open.spotify.com/embed/episode/0Ep1s0de0Ep1s0de0Ep1s0')
  })

  it('Spotify: a missing track is a 400; a malformed oEmbed body falls back', async () => {
    const canonical = 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'
    expect((await setup({ [spOembed(canonical)]: new Response('', { status: 404 }) }).post({ url: canonical })).status).toBe(400)
    const t = setup({ [spOembed(canonical)]: jsonRes('not json') })
    const body = await ok(await t.post({ url: canonical }))
    expect(body.title).toBe('Spotify track')
    expect(body.thumb).toBeNull()
    expect(t.cache.store.size).toBe(0)
  })

  it('Apple Music song: Open Graph from the page', async () => {
    const page = 'https://music.apple.com/us/song/blues-walk/1440818839'
    const t = setup({ [page]: html(fixture('apple-song.html')) })
    const body = await ok(await t.post({ url: `${page}?ls=1&at=1000lHKX` }))
    expect(body).toEqual({
      provider: 'apple',
      type: 'song',
      title: 'Blues Walk by The Groove Trio',
      thumb: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/aa/bb/cc/aabbcc00-1111-2222-3333-444455556666/cover.jpg/1200x630wp-60.jpg',
      durationSec: 234,
      embedUrl: 'https://embed.music.apple.com/us/song/blues-walk/1440818839',
      url: page,
    })
  })

  it('Apple Music: a song inside an album keeps ?i=, and an unreachable page still embeds', async () => {
    const t = setup()
    const body = await ok(await t.post({ url: 'https://music.apple.com/gb/album/groove-sessions/1440818000?i=1440818839&uo=4' }))
    expect(body).toMatchObject({
      provider: 'apple',
      type: 'song',
      title: 'Apple Music song',
      thumb: null,
      embedUrl: 'https://embed.music.apple.com/gb/album/groove-sessions/1440818000?i=1440818839',
    })
    expect(t.cache.store.size).toBe(0)
  })

  it('Apple Music: an album or playlist is a playlist; <title> is the fallback title', async () => {
    const page = 'https://music.apple.com/us/playlist/wcs-favourites/pl.u-AbCdEfGh'
    const t = setup({ [page]: html('<html><head><title>WCS Favourites - Apple Music</title></head></html>') })
    const body = await ok(await t.post({ url: page }))
    expect(body).toMatchObject({ type: 'playlist', title: 'WCS Favourites', embedUrl: 'https://embed.music.apple.com/us/playlist/wcs-favourites/pl.u-AbCdEfGh' })
    const t2 = setup()
    const music = await ok(await t2.post({ url: 'https://music.apple.com/us/music-video/blues-walk/1440818777' }))
    expect(music).toMatchObject({ type: 'video', title: 'Apple Music video' })
  })

  it('Instagram post: link out, title from Open Graph', async () => {
    const page = 'https://www.instagram.com/p/C0d3Ab12xyz/'
    const t = setup({ [page]: html(fixture('instagram-post.html')) })
    const body = await ok(await t.post({ url: 'https://instagram.com/p/C0d3Ab12xyz/?igsh=MWQ1ZGUxMzBkMA==&utm_source=qr' }))
    expect(body).toEqual({
      provider: 'instagram',
      type: 'video',
      title: 'Maya on Instagram: "Friday night practice at Bop Night 🕺 #westcoastswing"',
      thumb: 'https://scontent.cdninstagram.com/v/t51.29350-15/440000000_000000000000000_0000000000000000000_n.jpg?stp=dst-jpg_e35&_nc_ht=scontent.cdninstagram.com',
      durationSec: null,
      embedUrl: null,
      url: page,
    })
  })

  it('Instagram reel behind a login wall: "Instagram post", no embed', async () => {
    const page = 'https://www.instagram.com/reel/C0d3Ab12xyz/'
    const t = setup({ [page]: html(fixture('instagram-login.html')) })
    const body = await ok(await t.post({ url: 'https://www.instagram.com/maya.dances/reel/C0d3Ab12xyz/' }))
    expect(body).toMatchObject({ provider: 'instagram', title: 'Instagram post', embedUrl: null, thumb: null, url: page })
  })

  it('Instagram unreachable: "Instagram post"', async () => {
    const t = setup({ 'https://www.instagram.com/p/C0d3Ab12xyz/': () => Promise.reject(new Error('ECONNREFUSED')) })
    const body = await ok(await t.post({ url: 'https://www.instagram.com/p/C0d3Ab12xyz/' }))
    expect(body.title).toBe('Instagram post')
    expect(t.cache.store.size).toBe(0)
  })

  it('a generic page with Open Graph tags', async () => {
    const page = 'https://bopnight.example.com/thursday'
    const t = setup({ [page]: html(fixture('generic-og.html')) })
    const body = await ok(await t.post({ url: `${page}#top` }))
    expect(body).toEqual({
      provider: 'web',
      type: 'note',
      title: 'Bop Night: Thursday Social & Lesson',
      thumb: 'https://bopnight.example.com/img/bop-night-poster.png',
      durationSec: 95,
      embedUrl: null,
      url: page,
    })
  })

  it('a generic page without Open Graph tags uses <title>', async () => {
    const page = 'https://www.dancenotes.example.org/triples'
    const t = setup({ [page]: html(fixture('generic-plain.html')) })
    const body = await ok(await t.post({ url: page }))
    expect(body).toEqual({ provider: 'web', type: 'note', title: 'Triple steps: a practice checklist', thumb: null, durationSec: null, embedUrl: null, url: page })
  })

  it('a page with no title at all uses the hostname', async () => {
    const page = 'https://www.dancenotes.example.org/bare'
    const t = setup({ [page]: html(fixture('generic-bare.html')) })
    expect((await ok(await t.post({ url: page }))).title).toBe('dancenotes.example.org')
  })

  it('a non-HTML link, or a page that errors, uses the hostname', async () => {
    const pdf = 'https://files.example.org/patterns.pdf'
    const t = setup({ [pdf]: new Response('%PDF-1.7', { headers: { 'content-type': 'application/pdf' } }) })
    expect(await ok(await t.post({ url: pdf }))).toMatchObject({ title: 'files.example.org', type: 'note' })
    expect(t.cache.store.size).toBe(1)
    const t2 = setup()
    expect((await ok(await t2.post({ url: 'https://files.example.org/missing' }))).title).toBe('files.example.org')
    expect(t2.cache.store.size).toBe(0)
  })

  it('follows a public redirect and resolves relative images against the final URL', async () => {
    const t = setup({
      'https://short.example.com/x': new Response(null, { status: 301, headers: { location: 'https://blog.example.com/posts/1' } }),
      'https://blog.example.com/posts/1': html('<head><meta name="twitter:title" content="Spins"><meta name="twitter:image" content="cover.jpg"><meta property="video:duration" content="PT1M5S"></head>'),
    })
    const body = await ok(await t.post({ url: 'https://short.example.com/x' }))
    expect(body).toMatchObject({ title: 'Spins', thumb: 'https://blog.example.com/posts/cover.jpg', durationSec: 65, url: 'https://short.example.com/x' })
  })

  it('decodes a page in its declared charset', async () => {
    const page = 'https://latin.example.com/'
    const bytes = new Uint8Array([...Buffer.from('<head><title>Caf'), 0xe9, ...Buffer.from(' swing</title></head>')])
    const t = setup({ [page]: html(bytes, { headers: { 'content-type': 'text/html; charset=windows-1252' } }) })
    expect((await ok(await t.post({ url: page }))).title).toBe('Café swing')
  })
})
