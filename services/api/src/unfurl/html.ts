// Reads Open Graph and Twitter-card tags, and the <title>, out of an HTML page.
// A small tolerant scanner, not a full parser: it only needs <meta> and <title>
// from the <head>.

export interface PageMeta {
  /** Meta tags by lowercased property or name; the first one wins. */
  meta: Map<string, string>
  title: string | null
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

const ATTR = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g

function attrs(tag: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const m of tag.matchAll(ATTR)) {
    const k = m[1].toLowerCase()
    if (!out.has(k)) out.set(k, decodeEntities(m[2] ?? m[3] ?? m[4] ?? ''))
  }
  return out
}

export function parseHtml(html: string): PageMeta {
  // Only the head matters, and it keeps the scan short on huge pages.
  const end = html.search(/<\/head\s*>|<body[\s>]/i)
  const head = end > 0 ? html.slice(0, end) : html.slice(0, 512 * 1024)
  const meta = new Map<string, string>()
  for (const m of head.matchAll(/<meta\b([^>]*)>/gi)) {
    const a = attrs(m[1])
    const key = (a.get('property') ?? a.get('name') ?? a.get('itemprop'))?.toLowerCase()
    const content = a.get('content')
    if (key && content !== undefined && !meta.has(key)) meta.set(key, content)
  }
  const t = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(head)
  return { meta, title: t ? decodeEntities(t[1]) : null }
}

/** Collapses whitespace and strips bidi marks; null when nothing is left. */
export function cleanText(s: string | null | undefined, max = 100): string | null {
  if (!s) return null
  const t = s.replace(/[‎‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim()
  if (!t) return null
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

/** Seconds from "234", "234.5" or an ISO 8601 duration such as "PT3M54S". */
export function parseDuration(s: string | null | undefined): number | null {
  if (!s) return null
  const v = s.trim()
  if (/^\d+(\.\d+)?$/.test(v)) return Math.round(Number(v))
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(v)
  if (!m || v === 'P' || /T$/i.test(v)) return null
  const [, d, h, min, sec] = m
  return Math.round(Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(sec ?? 0))
}

/** An absolute http(s) URL from `raw` relative to `base`, or null. */
export function absoluteHttpUrl(raw: string | null | undefined, base: string): string | null {
  if (!raw) return null
  try {
    const u = new URL(raw.trim(), base)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return u.href.length <= 2048 ? u.href : null
  } catch {
    return null
  }
}

/** Decodes a body with the charset from Content-Type or a <meta charset>, falling back to UTF-8. */
export function decodeBody(body: Uint8Array, contentType: string | null): string {
  const fromHeader = /charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1]
  const sniff = new TextDecoder('latin1').decode(body.subarray(0, 2048))
  const fromMeta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(sniff)?.[1]
  for (const label of [fromHeader, fromMeta]) {
    if (!label) continue
    try {
      return new TextDecoder(label).decode(body)
    } catch {
      /* unknown label: try the next */
    }
  }
  return new TextDecoder('utf-8').decode(body)
}
