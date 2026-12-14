import { describe, expect, it } from 'vitest'
import { absoluteHttpUrl, cleanText, decodeBody, decodeEntities, parseDuration, parseHtml } from '../../src/unfurl/html.ts'
import { matchProvider, normalizeUrl } from '../../src/unfurl/providers.ts'

describe('html helpers', () => {
  it('parses meta tags in any attribute order and quoting, first one wins', () => {
    const p = parseHtml(`<head><meta content=x property=og:title><meta property="og:title" content="y"><meta name='Twitter:Image' content='i.png'><meta itemprop="duration" content="PT2M"><meta property="og:empty"></head>`)
    expect(p.meta.get('og:title')).toBe('x')
    expect(p.meta.get('twitter:image')).toBe('i.png')
    expect(p.meta.get('duration')).toBe('PT2M')
    expect(p.meta.has('og:empty')).toBe(false)
    expect(p.title).toBeNull()
  })

  it('decodes entities', () => {
    expect(decodeEntities('a &amp; b &lt;&gt; &quot;q&quot; &#39;s&#x27; &#128378; &nbsp;&bogus; &#0;')).toBe('a & b <> "q" \'s\' 🕺  &bogus; &#0;')
  })

  it('cleanText trims, collapses, strips bidi marks and truncates to 100', () => {
    expect(cleanText('  ‎Hi   there \n')).toBe('Hi there')
    expect(cleanText('   ')).toBeNull()
    expect(cleanText(null)).toBeNull()
    const long = cleanText('x'.repeat(300))!
    expect(long).toHaveLength(100)
    expect(long.endsWith('…')).toBe(true)
  })

  it('parseDuration', () => {
    expect(parseDuration('95')).toBe(95)
    expect(parseDuration('12.6')).toBe(13)
    expect(parseDuration('PT3M54S')).toBe(234)
    expect(parseDuration('PT1H')).toBe(3600)
    expect(parseDuration('P1DT1S')).toBe(86401)
    expect(parseDuration('P')).toBeNull()
    expect(parseDuration('PT')).toBeNull()
    expect(parseDuration('soon')).toBeNull()
    expect(parseDuration(null)).toBeNull()
  })

  it('absoluteHttpUrl', () => {
    expect(absoluteHttpUrl('/a.png', 'https://x.example.com/p/q')).toBe('https://x.example.com/a.png')
    expect(absoluteHttpUrl('javascript:alert(1)', 'https://x.example.com/')).toBeNull()
    expect(absoluteHttpUrl('http://[bad', 'https://x.example.com/')).toBeNull()
    expect(absoluteHttpUrl(`https://x.example.com/${'a'.repeat(3000)}`, 'https://x.example.com/')).toBeNull()
    expect(absoluteHttpUrl(null, 'https://x.example.com/')).toBeNull()
  })

  it('decodeBody honours <meta charset> and survives unknown labels', () => {
    const bytes = new Uint8Array([...Buffer.from('<meta charset="iso-8859-1"><title>Caf'), 0xe9, ...Buffer.from('</title>')])
    expect(decodeBody(bytes, 'text/html')).toContain('Café')
    expect(decodeBody(Buffer.from('ok'), 'text/html; charset=klingon')).toBe('ok')
  })
})

describe('providers', () => {
  it('normalizeUrl drops tracking params and the fragment only', () => {
    expect(normalizeUrl(new URL('https://a.example.com/x?utm_source=1&UTM_Medium=2&si=3&fbclid=4&gclid=5&igsh=6&id=7#frag')).href).toBe('https://a.example.com/x?id=7')
    expect(normalizeUrl(new URL('https://a.example.com/x?utm_source=1')).href).toBe('https://a.example.com/x')
  })

  it.each([
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/channel/UC123',
    'https://www.youtube.com/',
    'https://youtu.be/',
    'https://open.spotify.com/user/abc',
    'https://open.spotify.com/track/tooShort',
    'https://open.spotify.com/toString/4uLU6hMCjMI75M1A2tKUQC',
    'https://music.apple.com/us/artist/foo/123',
    'https://music.apple.com/us/song/a/b/c/123',
    'https://music.apple.com/usa/song/x/123',
    'https://music.apple.com/us/song/x/abc',
    'https://music.apple.com/us/song/bad!slug/123',
    'https://www.instagram.com/maya.dances/',
    'https://www.instagram.com/a/b/p/C0d3Ab12xyz/',
    'https://www.instagram.com/p/x/',
    'https://example.com/watch?v=aB3dE5fG7hJ',
  ])('not a provider link: %s', (url) => {
    expect(matchProvider(new URL(url))).toBeNull()
  })

  it('Spotify embed links and Apple embed links are recognised too', () => {
    expect(matchProvider(new URL('https://open.spotify.com/embed/album/1DFixLWuPkv3KT3TnV35m3'))).toMatchObject({ kind: 'album', type: 'playlist' })
    expect(matchProvider(new URL('https://embed.music.apple.com/us/album/1440818000'))).toMatchObject({ type: 'playlist', embedUrl: 'https://embed.music.apple.com/us/album/1440818000' })
    expect(matchProvider(new URL('https://music.apple.com/us/album/x/1440818000?i=abc'))).toMatchObject({ type: 'playlist' })
    expect(matchProvider(new URL('https://www.youtube.com/live/aB3dE5fG7hJ'))).toMatchObject({ kind: 'video' })
    expect(matchProvider(new URL('https://open.spotify.com/show/5pRaCt1ceWcsPlAyL1st90'))).toMatchObject({ type: 'playlist' })
  })
})
