import { describe, expect, it } from 'vitest'
import { contentHash, Lru } from '../src/cache.ts'
import { esc, injectTags, ogTags } from '../src/html.ts'
import { qrMatrix } from '../src/render/qr.ts'
import { fetchShell } from '../src/shell.ts'
import { eventWhen, sceneLabel } from '../src/views.ts'
import { SEED } from '@8bit/shared'
import { FONT_SPECS } from '../src/render/fonts.ts'
import { digitRuns, layout } from '../src/render/layouts.ts'
import { renderPng } from '../src/render/render.ts'
import type { BoardView } from '../src/views.ts'
import { SHELL } from './helpers.ts'

describe('cache', () => {
  it('contentHash is stable and input-sensitive', () => {
    expect(contentHash({ a: 1 })).toBe(contentHash({ a: 1 }))
    expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }))
    expect(contentHash('x')).toMatch(/^[\w-]{27}$/)
  })
  it('the LRU keeps the most recently used entries', () => {
    const l = new Lru<number>(2)
    l.set('a', 1)
    l.set('b', 2)
    expect(l.get('a')).toBe(1)
    l.set('c', 3)
    expect(l.get('b')).toBeUndefined()
    expect(l.get('a')).toBe(1)
    expect(l.get('c')).toBe(3)
    expect(l.size).toBe(2)
  })
})

describe('html', () => {
  it('esc escapes the five HTML specials', () => {
    expect(esc(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
  })
  it('injectTags replaces the shell title and description and keeps everything else', () => {
    const out = injectTags(SHELL, ogTags({ title: 'T', description: 'D', url: 'https://x/u/a', image: 'https://x/i.png', imageAlt: 'A' }))
    expect(out).toContain('<title>T</title>')
    expect(out).not.toContain('<title>WCS Trainer</title>')
    expect(out.match(/name="description"/g)).toHaveLength(1)
    expect(out).toContain('<div id="root"></div>')
    expect(out.indexOf('<meta charset')).toBeLessThan(out.indexOf('og:title'))
  })
  it('injectTags copes with a shell without <meta charset> or <head>', () => {
    expect(injectTags('<html><head></head><body></body></html>', '<title>T</title>')).toMatch(/<head><!--|<head>\s*<!--/)
    expect(injectTags('hello', '<title>T</title>')).toContain('<title>T</title>')
  })
})

describe('shell', () => {
  it('fetches once per TTL, keeps the last good copy when Hosting fails, and ignores non-app pages', async () => {
    let t = 0
    let calls = 0
    let mode: 'ok' | 'down' | 'junk' = 'ok'
    const fake = (async () => {
      calls++
      if (mode === 'down') throw new Error('offline')
      return new Response(mode === 'ok' ? SHELL : '<html>error page</html>', { status: 200 })
    }) as typeof fetch
    const shell = fetchShell('https://x/', { ttlMs: 1000, fetch: fake, now: () => t })
    expect(await shell()).toBe(SHELL)
    expect(await shell()).toBe(SHELL)
    expect(calls).toBe(1)
    t = 2000
    mode = 'down'
    expect(await shell()).toBe(SHELL)
    mode = 'junk'
    expect(await shell()).toBe(SHELL)
    expect(calls).toBe(3)
    const none = fetchShell('https://x/', { fetch: (async () => { throw new Error('x') }) as typeof fetch })
    expect(await none()).toBeUndefined()
  })
})

describe('views and QR', () => {
  it('labels scenes and event times', () => {
    expect(sceneLabel('dc')).toBe('DC')
    expect(sceneLabel('new-york')).toBe('New York')
    expect(eventWhen(SEED.events.ev_bop)).toBe('Thursdays 20:00–23:30')
    expect(eventWhen({ ...SEED.events.ev_bop, schedule: 'FREQ=WEEKLY;BYDAY=MO,WE' })).toBe('Mondays and Wednesdays 20:00–23:30')
  })
  it('the QR matrix is square with finder patterns', () => {
    const m = qrMatrix('https://trainwcs.com/u/maya')
    expect(m.size).toBeGreaterThanOrEqual(21)
    expect(m.dark(0, 0) && m.dark(6, 0) && m.dark(0, 6)).toBe(true)
  })
})

describe('pixel-font digits (Head Digits)', () => {
  // Pixelify Sans's "5" reads as "S", so digits in pixel text are drawn in
  // Figtree, as the web app does with its "Head Digits" unicode-range face.
  type Node = { type: string; props: { style?: Record<string, unknown>; children?: unknown } }
  const walk = (n: unknown, out: Node[] = []): Node[] => {
    if (!n || typeof n !== 'object') return out
    if (Array.isArray(n)) {
      for (const c of n) walk(c, out)
      return out
    }
    const el = n as Node
    out.push(el)
    walk(el.props?.children, out)
    return out
  }
  const textOf = (n: Node): string => {
    const k = n.props.children
    const kids = Array.isArray(k) ? k : [k]
    return kids.map((c) => (typeof c === 'string' ? c : c && typeof c === 'object' ? textOf(c as Node) : '')).join('')
  }
  const board: BoardView = {
    kind: 'board', kicker: 'WCS TRAINER · DECEMBER', headline: 'Top 5 this month', join: 'Join us', url: 'https://trainwcs.com/u/maya',
    rows: [{ name: 'Maya', days: 15, sprite: SEED.users.u_maya.sprite }],
    warming: [],
  }

  it('splits text into digit and non-digit runs', () => {
    expect(digitRuns('Top 5 in 28 days')).toEqual([
      { digits: false, text: 'Top ' }, { digits: true, text: '5' }, { digits: false, text: ' in ' },
      { digits: true, text: '28' }, { digits: false, text: ' days' },
    ])
    expect(digitRuns('Dani')).toEqual([{ digits: false, text: 'Dani' }])
    expect(digitRuns('')).toEqual([])
  })

  it('draws only the digits of pixel text in Head Digits, in both sizes', () => {
    for (const size of ['link', 'story'] as const) {
      const nodes = walk(layout(board, size))
      const digitSpans = nodes.filter((n) => n.type === 'span' && n.props.style?.fontFamily === 'Head Digits')
      expect(digitSpans.map(textOf)).toEqual(expect.arrayContaining(['5']))
      for (const s of digitSpans) expect(textOf(s)).toMatch(/^[0-9]+$/)
      // The headline keeps its words in Pixelify, inline with the digit run, so it still wraps.
      const headline = nodes.find((n) => n.type === 'div' && textOf(n) === 'Top 5 this month' && n.props.style?.fontFamily === 'Pixelify Sans')
      expect(headline?.props.style?.display).toBe('block')
    }
  })

  it('registers Figtree 600 and 800 as Head Digits for Pixelify 500 and 700, and renders', async () => {
    const heads = FONT_SPECS.filter((f) => f.name === 'Head Digits')
    expect(heads.map((f) => [f.weight, f.file])).toEqual([[500, 'figtree-latin-600-normal.woff'], [700, 'figtree-latin-800-normal.woff']])
    const png = await renderPng(board, 'link')
    expect(png.subarray(1, 4).toString()).toBe('PNG')
  })
})
