// Drill videos: which links count, and what they become.
import { describe, expect, it } from 'vitest'
import { asDrill } from '../src/data/drill.ts'
import { parseVideo, startSeconds } from '../src/media/video.ts'
import { SEED } from '@8bit/shared'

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
  it('Instagram reels and posts open in Instagram', () => {
    expect(parseVideo('https://www.instagram.com/reel/Cabc123/?igsh=x')).toEqual({ provider: 'instagram', kind: 'reel', id: 'Cabc123', url: 'https://www.instagram.com/reel/Cabc123/', embedUrl: null })
    expect(parseVideo('https://instagram.com/someone/p/Cabc123')).toMatchObject({ kind: 'p', url: 'https://www.instagram.com/p/Cabc123/' })
  })
  it('anything else is not a drill video', () => {
    for (const bad of ['', '   ', 'not a link', 'https://vimeo.com/1', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/@channel', 'https://www.instagram.com/someone/']) {
      expect(parseVideo(bad)).toBeNull()
    }
  })
})

describe('asDrill', () => {
  it('drills stay drills; an old video with a link we can show reads as a drill; songs and notes stay gone', () => {
    const drill = SEED.items.it_rio_anchor
    expect(asDrill(drill)).toBe(drill)
    expect(asDrill({ ...drill, type: 'video', url: 'https://www.youtube.com/watch?v=TESTVIDEO01' })).toMatchObject({ type: 'drill' })
    expect(asDrill({ ...drill, type: 'video', url: 'https://vimeo.com/1' })).toBeNull()
    expect(asDrill({ ...drill, type: 'note' })).toBeNull()
    expect(asDrill({ ...drill, type: 'song', url: 'https://www.youtube.com/watch?v=TESTVIDEO01' })).toBeNull()
    expect(asDrill(null)).toBeNull()
  })
})
