// The share pictures, in two sizes each: link (1200×630, for previews and
// posts) and story (1080×1920). Layout and colours follow the canvas: the
// dance card (S8, DanceCard.dc.html) and the share board (S24, ShareBoard.dc.html).
import { SHARE_POSE } from '../../../../apps/web/src/pixel/sharePose.ts'
import { STUDIO_W } from '../../../../apps/web/src/pixel/studio.ts'
import type { BoardView, CardView, MeView, SharedView, StudioView, View } from '../views.ts'
import { BRAND, shortUrl } from '../views.ts'
import { icon, qr, sprite, studio } from './art.ts'
import { h, type El } from './h.ts'

export type Size = 'link' | 'story'
export const SIZES: Record<Size, { width: number; height: number }> = {
  link: { width: 1200, height: 630 },
  story: { width: 1080, height: 1920 },
}

const C = {
  ink: '#0b0b0d',
  panel: '#18181d',
  gold: '#ffc94a',
  cream: '#f5f0e6',
  muted: '#b2b2bd',
  dark: '#111114',
  plum: '#2b2350',
  coral: '#ff7a66',
  goldInk: '#1a1408',
}
const PIXEL = 'Pixelify Sans'
const BODY = 'Figtree'
/** Figtree, registered for the digits in pixel-font text (fonts.ts). */
const HEAD_DIGITS = 'Head Digits'

const text = (s: string, style: Record<string, string | number>) => h('div', style, s)
const clamp = (lines: number) => ({ lineClamp: lines, overflow: 'hidden' as const })

/** Pixel-font text split into runs: digits apart from everything else ("Day 5" → ["Day ", "5"]). */
export function digitRuns(s: string): { digits: boolean; text: string }[] {
  return (s.match(/[0-9]+|[^0-9]+/g) ?? []).map((t) => ({ digits: /^[0-9]/.test(t), text: t }))
}

/**
 * Text in Pixelify Sans whose digits are drawn in Figtree ("Head Digits", the
 * same weight band as the web app), so a 5 never reads as an S. Without
 * digits it is plain text(). With them the runs sit inline in one block, so
 * the line still wraps; a line clamp becomes a max height (no ellipsis).
 */
function pixel(s: string, style: Record<string, string | number>): El {
  const runs = digitRuns(s)
  if (!runs.some((r) => r.digits)) return text(s, style)
  const { lineClamp, ...rest } = style
  const lines = typeof lineClamp === 'number' ? lineClamp : 0
  const lh = typeof style.lineHeight === 'number' ? style.lineHeight : 1.2
  const fs = typeof style.fontSize === 'number' ? style.fontSize : 0
  const box: Record<string, string | number> = lines && fs ? { overflow: 'hidden', maxHeight: Math.ceil(lines * lh * fs) } : {}
  const kids = runs.map((r) => (r.digits ? { type: 'span', props: { style: { fontFamily: HEAD_DIGITS }, children: r.text } } : r.text))
  return { type: 'div', props: { style: { ...rest, ...box, display: 'block' }, children: kids } }
}

function bubble(s: string, scale: number, left: number, top: number, maxWidth: number): El | null {
  if (!s.trim()) return null
  return pixel(s, {
    position: 'absolute', left, top, maxWidth,
    background: C.cream, color: C.dark, border: `${scale}px solid ${C.dark}`, borderRadius: scale * 2,
    padding: `${scale * 2}px ${scale * 4}px`, fontFamily: PIXEL, fontWeight: 500, fontSize: scale * 7.5, lineHeight: 1.2,
  })
}

const wordmark = (size: number) => pixel(BRAND, { fontFamily: PIXEL, fontWeight: 700, fontSize: size, color: C.gold, lineHeight: 1 })

/** The studio scene with the owner and their catchphrase, at studio scale `s`. */
function scene(v: CardView | StudioView, s: number, border = 0) {
  return studio(
    v.room, v.shelf, SHARE_POSE(v.sprite, v.move), s,
    { borderRadius: s * 2, overflow: 'hidden', ...(border ? { border: `${border}px solid ${C.gold}` } : {}) },
    bubble(v.bubble, s, 112 * s, 40 * s, (STUDIO_W - 118) * s),
  )
}

// ---------- dance card (S8) ----------

function card(v: CardView, size: Size): El {
  if (size === 'link') {
    return h('div', { width: 1200, height: 630, padding: 24, background: C.ink, fontFamily: BODY, color: C.cream },
      h('div', { flexGrow: 1, gap: 28, padding: 24, background: C.panel, border: `6px solid ${C.gold}`, borderRadius: 16 },
        scene(v, 3),
        h('div', { flexDirection: 'column', flexGrow: 1, flexBasis: 0, minWidth: 0, justifyContent: 'space-between' },
          wordmark(28),
          h('div', { flexDirection: 'column', gap: 8 },
            pixel(v.name, { fontFamily: PIXEL, fontWeight: 700, fontSize: 54, lineHeight: 1.05, ...clamp(2) }),
            text(v.meta, { fontSize: 24, color: C.muted, ...clamp(2) }),
          ),
          h('div', { flexDirection: 'column', gap: 6 },
            text(v.cta, { fontSize: 26, fontWeight: 700, color: C.gold }),
            text(shortUrl(v.url), { fontSize: 20, color: C.muted }),
          ),
          qr(v.url, 190),
        ),
      ),
    )
  }
  return h('div', { width: 1080, height: 1920, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 64, background: C.ink, fontFamily: BODY, color: C.cream },
    wordmark(96),
    h('div', { width: 1024, flexDirection: 'column', gap: 40, padding: 24, background: C.panel, border: `8px solid ${C.gold}`, borderRadius: 20 },
      scene(v, 4),
      h('div', { flexDirection: 'column', gap: 14, padding: '0 8px' },
        pixel(v.name, { fontFamily: PIXEL, fontWeight: 700, fontSize: 104, lineHeight: 1, ...clamp(2) }),
        text(v.meta, { fontSize: 42, color: C.muted, ...clamp(2) }),
      ),
      h('div', { gap: 32, alignItems: 'center', padding: '0 8px 8px' },
        h('div', { flexDirection: 'column', gap: 14, flexGrow: 1, flexBasis: 0, minWidth: 0 },
          text(v.cta, { fontSize: 48, fontWeight: 700, color: C.gold }),
          text(shortUrl(v.url), { fontSize: 36, color: C.muted }),
        ),
        qr(v.url, 360),
      ),
    ),
    text('Scan to add me, and make your own dancer', { fontSize: 40, color: C.muted }),
  )
}

// ---------- studio ----------

function studioPic(v: StudioView, size: Size): El {
  if (size === 'link') {
    return h('div', { width: 1200, height: 630, padding: 15, gap: 18, background: C.ink, fontFamily: BODY, color: C.cream },
      scene(v, 4),
      h('div', { flexDirection: 'column', flexGrow: 1, flexBasis: 0, minWidth: 0, justifyContent: 'space-between', paddingTop: 6 },
        wordmark(26),
        h('div', { flexDirection: 'column', gap: 8 },
          pixel(v.name, { fontFamily: PIXEL, fontWeight: 700, fontSize: 34, lineHeight: 1.05, ...clamp(4) }),
          text(v.meta, { fontSize: 20, color: C.muted, ...clamp(3) }),
        ),
        h('div', { flexDirection: 'column', gap: 8 },
          text('Come visit', { fontSize: 22, fontWeight: 700, color: C.gold }),
          qr(v.url, 190),
        ),
      ),
    )
  }
  return h('div', { width: 1080, height: 1920, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 48, background: C.ink, fontFamily: BODY, color: C.cream },
    wordmark(72),
    h('div', { flexDirection: 'column', alignItems: 'center', gap: 12, maxWidth: 960 },
      pixel(v.name, { fontFamily: PIXEL, fontWeight: 700, fontSize: 84, lineHeight: 1.05, textAlign: 'center', ...clamp(2) }),
      text(v.meta, { fontSize: 38, color: C.muted }),
    ),
    scene(v, 4, 8),
    h('div', { gap: 36, alignItems: 'center', width: 960 },
      qr(v.url, 300),
      h('div', { flexDirection: 'column', gap: 12, flexGrow: 1, flexBasis: 0, minWidth: 0 },
        text(`Come visit on ${BRAND}`, { fontSize: 46, fontWeight: 700, color: C.gold }),
        text(shortUrl(v.url), { fontSize: 34, color: C.muted }),
      ),
    ),
  )
}

// ---------- share board (S24) ----------

function podium(v: BoardView, k: number) {
  // Second, first, third, as on the canvas. Bar heights keep the canvas's 50 : 72 : 36.
  const spots = [
    { i: 1, bar: 50, bg: C.muted, fg: C.dark },
    { i: 0, bar: 72, bg: C.gold, fg: C.goldInk },
    { i: 2, bar: 36, bg: C.coral, fg: C.goldInk },
  ].filter((p) => v.rows[p.i])
  return h('div', { alignItems: 'flex-end', justifyContent: 'center', gap: 6 * k },
    ...spots.map((p) => {
      const r = v.rows[p.i]
      return h('div', { flexDirection: 'column', alignItems: 'center', width: 74 * k },
        // Everyone on the podium does their own move, as on every share picture.
        sprite(SHARE_POSE(r.sprite, r.move), Math.round(1.4 * k)),
        h('div', { width: '100%', height: p.bar * k, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: p.bg, color: p.fg, fontSize: 12 * k, padding: `0 ${2 * k}px` },
          text(r.name, { fontWeight: 700, maxWidth: '100%', ...clamp(1) }),
          text(`${r.days} ${r.days === 1 ? 'day' : 'days'}`, {}),
        ),
      )
    }),
  )
}

function rest(v: BoardView, fontSize: number, gap: number) {
  const warming = v.warming.length
    ? [text(`Warming up: ${v.warming.join(', ')}`, { color: C.muted, ...clamp(2) })]
    : []
  if (v.rows.length === 0) return h('div', { flexDirection: 'column', gap, fontSize }, text('The board fills up as people practice. One drill counts!', { color: C.cream }), ...warming)
  return h('div', { flexDirection: 'column', gap, fontSize },
    ...v.rows.slice(3).map((r, i) => text(`${i + 4} · ${r.name} · ${r.days} ${r.days === 1 ? 'day' : 'days'}`, { ...clamp(1) })),
    ...warming,
  )
}

function join(v: BoardView, qrPx: number, fontSize: number) {
  return h('div', { alignItems: 'center', gap: fontSize * 0.8 },
    qr(v.url, qrPx),
    h('div', { flexDirection: 'column', fontSize, lineHeight: 1.35 },
      text(v.join, {}),
      text(shortUrl(v.url), { fontWeight: 700, color: C.gold }),
    ),
  )
}

function board(v: BoardView, size: Size): El {
  const kicker = (fs: number) => pixel(v.kicker, { fontFamily: PIXEL, fontWeight: 700, fontSize: fs, color: C.gold })
  const headline = (fs: number) => pixel(v.headline, { fontFamily: PIXEL, fontWeight: 700, fontSize: fs, lineHeight: 1.05 })
  if (size === 'link') {
    return h('div', { width: 1200, height: 630, padding: 20, background: C.ink, fontFamily: BODY, color: C.cream },
      h('div', { flexGrow: 1, gap: 40, padding: '26px 32px', background: C.plum, border: `6px solid ${C.gold}`, borderRadius: 16 },
        h('div', { flexDirection: 'column', width: 560, gap: 14 },
          kicker(24),
          headline(44),
          h('div', { flexGrow: 1 }),
          podium(v, 2.4),
        ),
        h('div', { flexDirection: 'column', flexGrow: 1, flexBasis: 0, minWidth: 0, gap: 16, paddingTop: 8 },
          rest(v, 24, 8),
          h('div', { flexGrow: 1 }),
          join(v, 150, 24),
        ),
      ),
    )
  }
  return h('div', { width: 1080, height: 1920, alignItems: 'center', justifyContent: 'center', background: C.ink, fontFamily: BODY, color: C.cream },
    h('div', { width: 1000, height: 1840, flexDirection: 'column', gap: 40, padding: '64px 56px', background: C.plum, border: `10px solid ${C.gold}`, borderRadius: 36 },
      kicker(50),
      headline(80),
      // The podium and list sit in the middle of the space under the headline, not stuck to it.
      h('div', { flexGrow: 1 }),
      podium(v, 3.6),
      rest(v, 42, 14),
      h('div', { flexGrow: 1.4 }),
      join(v, 230, 44),
    ),
  )
}

// ---------- me (S24's "Me" tab) ----------

function meStats(v: MeView, numFs: number, labelFs: number) {
  return h('div', { width: '100%', justifyContent: 'space-between' },
    ...v.stats.map(([n, label]) => h('div', { flexDirection: 'column', alignItems: 'center', flexGrow: 1, flexBasis: 0 },
      text(String(n), { fontFamily: HEAD_DIGITS, fontWeight: 700, fontSize: numFs, color: C.gold, lineHeight: 1.1 }),
      text(label, { fontSize: labelFs, color: C.muted }),
    )),
  )
}

function meJoin(v: MeView, qrPx: number, fontSize: number) {
  return h('div', { alignItems: 'center', gap: fontSize * 0.8 },
    qr(v.url, qrPx),
    h('div', { flexDirection: 'column', fontSize, lineHeight: 1.35 },
      text('Practice with me', {}),
      text(shortUrl(v.url), { fontWeight: 700, color: C.gold }),
    ),
  )
}

function me(v: MeView, size: Size): El {
  const kicker = (fs: number) => pixel(v.kicker, { fontFamily: PIXEL, fontWeight: 700, fontSize: fs, color: C.gold })
  const headline = (fs: number) => pixel(v.headline, { fontFamily: PIXEL, fontWeight: 700, fontSize: fs, lineHeight: 1.05 })
  const dancer = (scale: number, fs: number) => h('div', { flexDirection: 'column', alignItems: 'center', gap: fs * 0.4 },
    sprite(SHARE_POSE(v.sprite, v.move), scale),
    text(v.name, { fontSize: fs, fontWeight: 700, ...clamp(1) }),
  )
  if (size === 'link') {
    return h('div', { width: 1200, height: 630, padding: 20, background: C.ink, fontFamily: BODY, color: C.cream },
      h('div', { flexGrow: 1, gap: 40, padding: '26px 32px', background: C.plum, border: `6px solid ${C.gold}`, borderRadius: 16 },
        h('div', { flexDirection: 'column', width: 300, alignItems: 'center', justifyContent: 'center' }, dancer(10, 30)),
        h('div', { flexDirection: 'column', flexGrow: 1, flexBasis: 0, minWidth: 0, gap: 18 },
          kicker(24),
          headline(48),
          meStats(v, 64, 22),
          h('div', { flexGrow: 1 }),
          meJoin(v, 140, 24),
        ),
      ),
    )
  }
  return h('div', { width: 1080, height: 1920, alignItems: 'center', justifyContent: 'center', background: C.ink, fontFamily: BODY, color: C.cream },
    h('div', { width: 1000, height: 1840, flexDirection: 'column', gap: 48, padding: '64px 56px', background: C.plum, border: `10px solid ${C.gold}`, borderRadius: 36 },
      kicker(50),
      headline(88),
      h('div', { flexGrow: 1 }),
      h('div', { justifyContent: 'center' }, dancer(18, 52)),
      meStats(v, 110, 38),
      h('div', { flexGrow: 1 }),
      meJoin(v, 230, 44),
    ),
  )
}

// ---------- a shared drill or collection ----------

function sharedPic(v: SharedView, size: Size): El {
  const kicker = (fs: number) => pixel(v.kicker, { fontFamily: PIXEL, fontWeight: 700, fontSize: fs, color: C.gold })
  const title = (fs: number, lines: number) => pixel(v.title, { fontFamily: PIXEL, fontWeight: 700, fontSize: fs, lineHeight: 1.05, ...clamp(lines) })
  const what = v.what === 'collection' ? 'book' : 'drill'
  const lede = (fs: number) => (v.what === 'collection'
    ? text(v.lede, { fontFamily: HEAD_DIGITS, fontSize: fs, fontWeight: 700, color: C.gold })
    : text(v.lede, { fontSize: fs, color: C.cream, lineHeight: 1.35, ...clamp(4) }))
  const names = (fs: number, gap: number) => h('div', { flexDirection: 'column', gap },
    ...v.names.map((n, i) => h('div', { gap: fs * 0.6, alignItems: 'baseline' },
      text(String(i + 1), { fontFamily: HEAD_DIGITS, fontWeight: 700, fontSize: fs, color: C.gold, width: fs * 0.9, flexShrink: 0 }),
      text(n, { fontSize: fs, fontWeight: 600, flexGrow: 1, flexBasis: 0, minWidth: 0, ...clamp(1) }),
    )),
    ...(v.more ? [text(`and ${v.more} more`, { fontSize: fs * 0.85, color: C.muted, paddingLeft: fs * 1.5 })] : []),
  )
  const by = (scale: number, fs: number) => h('div', { alignItems: 'flex-end', gap: fs * 0.6 },
    sprite(SHARE_POSE(v.by.sprite, v.by.move), scale),
    h('div', { flexDirection: 'column', paddingBottom: fs * 0.4 },
      text('Shared by', { fontSize: fs * 0.8, color: C.muted }),
      text(v.by.name, { fontSize: fs, fontWeight: 700, ...clamp(1) }),
    ),
  )
  const open = (qrPx: number, fs: number) => h('div', { alignItems: 'center', gap: fs * 0.8 },
    qr(v.url, qrPx),
    h('div', { flexDirection: 'column', fontSize: fs, lineHeight: 1.35, flexGrow: 1, flexBasis: 0, minWidth: 0 },
      text(`Scan to practice it on ${BRAND}`, {}),
      text(shortUrl(v.url), { fontWeight: 700, color: C.gold, ...clamp(2) }),
    ),
  )
  if (size === 'link') {
    return h('div', { width: 1200, height: 630, padding: 20, background: C.ink, fontFamily: BODY, color: C.cream },
      h('div', { flexGrow: 1, gap: 36, padding: '26px 32px', background: C.plum, border: `6px solid ${C.gold}`, borderRadius: 16 },
        h('div', { flexDirection: 'column', flexGrow: 1, flexBasis: 0, minWidth: 0, gap: 14 },
          h('div', { alignItems: 'center', gap: 12 }, icon(what, 40), kicker(24)),
          title(46, 2),
          lede(26),
          names(24, 6),
        ),
        h('div', { flexDirection: 'column', width: 300, justifyContent: 'space-between', alignItems: 'flex-start' },
          by(5, 24),
          qr(v.url, 220),
          text(shortUrl(v.url), { fontSize: 18, fontWeight: 700, color: C.gold, ...clamp(2) }),
        ),
      ),
    )
  }
  return h('div', { width: 1080, height: 1920, alignItems: 'center', justifyContent: 'center', background: C.ink, fontFamily: BODY, color: C.cream },
    h('div', { width: 1000, height: 1840, flexDirection: 'column', gap: 40, padding: '64px 56px', background: C.plum, border: `10px solid ${C.gold}`, borderRadius: 36 },
      h('div', { alignItems: 'center', gap: 20 }, icon(what, 72), kicker(46)),
      title(92, 3),
      lede(v.what === 'collection' ? 56 : 44),
      names(46, 18),
      h('div', { flexGrow: 1 }),
      by(9, 44),
      open(260, 40),
    ),
  )
}

export function layout(v: View, size: Size): El {
  if (v.kind === 'shared') return sharedPic(v, size)
  if (v.kind === 'card') return card(v, size)
  if (v.kind === 'studio') return studioPic(v, size)
  if (v.kind === 'me') return me(v, size)
  return board(v, size)
}
