// Drill videos: which links count, and what they become.
import { describe, expect, it } from 'vitest'
import { asDrill } from '../src/data/drill.ts'
import { parseVideo, startSeconds } from '../src/media/video.ts'
import { Provider, SEED, WebLink } from '@8bit/shared'

describe('parseVideo', () => {
  it('YouTube videos, Shorts, youtu.be and embeds play here, tidy and without tracking', () => {
    expect(parseVideo('https://www.youtube.com/watch?v=TESTVIDEO01&si=abc')).toMatchObject({ provider: 'youtube', kind: 'video', url: 'https://www.youtube.com/watch?v=TESTVIDEO01', embedUrl: 'https://www.youtube-nocookie.com/embed/TESTVIDEO01?playsinline=1&rel=0' })
    expect(parseVideo('youtu.be/TESTVIDEO01')).toMatchObject({ url: 'https://www.youtube.com/watch?v=TESTVIDEO01' })
    expect(parseVideo('https://m.youtube.com/shorts/TESTVIDEO01')).toMatchObject({ kind: 'short', url: 'https://www.youtube.com/shorts/TESTVIDEO01' })
    expect(parseVideo('https://www.youtube.com/embed/TESTVIDEO01')).toMatchObject({ kind: 'video' })
  })
  it('keeps a start time, so a drill can point at the part that matters', () => {
    expect(parseVideo('https://youtu.be/TESTVIDEO01?t=90')).toMatchObject({ url: 'https://www.youtube.com/watch?v=TESTVIDEO01&t=90', embedUrl: expect.stringContaining('&start=90') })
    expect(startSeconds('1m30s')).toBe(90)
    expect(startSeconds('1h')).toBe(3600)
    expect(startSeconds('soon')).toBe(0)
  })
  it('Instagram reels and posts play in Instagram’s own embed', () => {
    expect(parseVideo('https://www.instagram.com/reel/Cabc123/?igsh=x')).toMatchObject({ provider: 'instagram', kind: 'reel', id: 'Cabc123', url: 'https://www.instagram.com/reel/Cabc123/', embedUrl: 'https://www.instagram.com/reel/Cabc123/embed/', shape: 'tall' })
    expect(parseVideo('https://instagram.com/someone/p/Cabc123')).toMatchObject({ kind: 'p', url: 'https://www.instagram.com/p/Cabc123/' })
  })
  it('TikTok, Vimeo (unlisted too), Loom and Facebook videos play in their own players', () => {
    expect(parseVideo('https://www.tiktok.com/@dancer.one/video/7234567890123456789?is_from_webapp=1')).toMatchObject({
      provider: 'tiktok', url: 'https://www.tiktok.com/@dancer.one/video/7234567890123456789', embedUrl: 'https://www.tiktok.com/player/v1/7234567890123456789?rel=0', shape: 'tall',
    })
    expect(parseVideo('vimeo.com/123456789')).toMatchObject({ provider: 'vimeo', embedUrl: 'https://player.vimeo.com/video/123456789?dnt=1' })
    expect(parseVideo('https://vimeo.com/123456789/abcdef1234')).toMatchObject({ url: 'https://vimeo.com/123456789/abcdef1234', embedUrl: 'https://player.vimeo.com/video/123456789?dnt=1&h=abcdef1234' })
    expect(parseVideo('https://www.loom.com/share/0123456789abcdef0123456789abcdef?sid=1')).toMatchObject({ provider: 'loom', embedUrl: 'https://www.loom.com/embed/0123456789abcdef0123456789abcdef' })
    expect(parseVideo('https://www.facebook.com/someone/videos/1234567890/')).toMatchObject({ provider: 'facebook', embedUrl: expect.stringContaining('https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Fsomeone%2Fvideos%2F1234567890%2F') })
  })
  it('Google Drive files and folders, Docs, Sheets and Slides show their previews', () => {
    expect(parseVideo('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing')).toMatchObject({
      provider: 'drive', kind: 'file', url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view', embedUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview', site: 'Google Drive',
    })
    expect(parseVideo('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz')).toMatchObject({ kind: 'file', embedUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview' })
    expect(parseVideo('https://drive.google.com/drive/u/0/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz')).toMatchObject({ kind: 'folder', embedUrl: 'https://drive.google.com/embeddedfolderview?id=1AbCdEfGhIjKlMnOpQrStUvWxYz#grid' })
    expect(parseVideo('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit?tab=t.0')).toMatchObject({ kind: 'doc', site: 'Google Docs', embedUrl: 'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview', shape: 'page' })
    expect(parseVideo('https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit')).toMatchObject({ kind: 'slides', embedUrl: 'https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/embed' })
  })
  it('Google Photos: a photo’s own address shows here; a shared album opens in Google Photos', () => {
    expect(parseVideo('https://lh3.googleusercontent.com/pw/AP1GczAbc=w1200-h900')).toMatchObject({ provider: 'photos', file: 'image', embedUrl: null })
    expect(parseVideo('https://photos.app.goo.gl/AbCdEf123')).toMatchObject({ provider: 'photos', kind: 'share', embedUrl: null, url: 'https://photos.app.goo.gl/AbCdEf123' })
    expect(parseVideo('https://photos.app.goo.gl/AbCdEf123')?.file).toBeUndefined()
  })
  it('links straight to a video, photo or sound play in the app; Dropbox links become the file', () => {
    expect(parseVideo('https://example.com/clips/anchor.MP4')).toMatchObject({ provider: 'file', file: 'video', label: 'Video', site: 'example.com' })
    expect(parseVideo('https://cdn.example.org/a/b.webp?x=1')).toMatchObject({ file: 'image', label: 'Photo' })
    expect(parseVideo('https://example.com/count.mp3')).toMatchObject({ file: 'audio', label: 'Sound' })
    expect(parseVideo('https://www.dropbox.com/scl/fi/abc/whip.mov?rlkey=k&dl=0')).toMatchObject({ file: 'video', url: 'https://www.dropbox.com/scl/fi/abc/whip.mov?rlkey=k&raw=1' })
  })
  it('any other https link is a link; http becomes https', () => {
    expect(parseVideo('https://wcs.example.com/notes/anchors?ref=1')).toEqual({ provider: 'web', kind: 'link', url: 'https://wcs.example.com/notes/anchors?ref=1', embedUrl: null, shape: 'wide', site: 'wcs.example.com', label: 'Link' })
    expect(parseVideo('http://example.com/a')).toMatchObject({ url: 'https://example.com/a' })
    expect(parseVideo('example.com')).toMatchObject({ url: 'https://example.com/' })
    // A YouTube link that isn't a video is still a link.
    expect(parseVideo('https://www.youtube.com/@channel')).toMatchObject({ provider: 'web' })
  })
  it('anything that isn’t an https web link is refused', () => {
    for (const bad of ['', '   ', 'not a link', 'javascript:alert(1)', 'data:text/html,hi', 'ftp://example.com/a', 'https://localhost/a', 'https://127.0.0.1/a', 'https://user:pw@example.com/', 'https://example.com:8080/', 'https://exa mple.com']) {
      expect(parseVideo(bad), bad).toBeNull()
    }
  })
  it('every link it saves passes the shared rules (the ones Firestore checks)', () => {
    for (const ok of ['youtu.be/TESTVIDEO01?t=9', 'https://vimeo.com/123456789', 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view', 'https://photos.app.goo.gl/AbCdEf123', 'https://example.com/a b.mp4'.replace(' ', '%20'), 'https://wcs.example.com/x?y=1#z']) {
      const v = parseVideo(ok)!
      expect(WebLink.safeParse(v.url).success, ok).toBe(true)
      expect(Provider.safeParse(v.provider).success).toBe(true)
    }
  })
})

describe('asDrill', () => {
  it('drills stay drills; an old video with a link we can show reads as a drill; songs and notes stay gone', () => {
    const drill = SEED.items.it_rio_anchor
    expect(asDrill(drill)).toBe(drill)
    expect(asDrill({ ...drill, type: 'video', url: 'https://www.youtube.com/watch?v=TESTVIDEO01' })).toMatchObject({ type: 'drill' })
    expect(asDrill({ ...drill, type: 'video', url: 'not a link' })).toBeNull()
    expect(asDrill({ ...drill, type: 'note' })).toBeNull()
    expect(asDrill({ ...drill, type: 'song', url: 'https://www.youtube.com/watch?v=TESTVIDEO01' })).toBeNull()
    expect(asDrill(null)).toBeNull()
  })
})
