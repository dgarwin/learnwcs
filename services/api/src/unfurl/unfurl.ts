// Turns a link into the normalised UnfurlResult: oEmbed for YouTube and
// Spotify, Open Graph for Apple Music, Instagram and any other page. Every
// fetch goes through the SSRF guard; results are cached for 7 days.
import { UnfurlResult } from '@8bit/shared'
import { cacheKey, isFresh, type UnfurlCache } from './cache.ts'
import { absoluteHttpUrl, cleanText, decodeBody, parseDuration, parseHtml, type PageMeta } from './html.ts'
import { matchProvider, normalizeUrl, type ProviderMatch } from './providers.ts'
import { checkUrl, guardedFetch, UnfurlError, type FetchLike, type GuardedResponse, type Lookup } from './ssrf.ts'

export interface UnfurlDeps {
  /** Outbound fetch. Production: `createPinnedFetch()`. Tests: a mock. Called with `redirect: 'manual'`. */
  fetch: FetchLike
  cache: UnfurlCache
  now: () => Date
  /** DNS resolver for the SSRF check. Defaults to the system resolver. */
  lookup?: Lookup
  /** Whole-request budget, all redirects included. Default 5000. */
  timeoutMs?: number
  /** Body cap. Default 2 MB. */
  maxBytes?: number
}

interface Outcome {
  result: UnfurlResult
  /** False for best-effort fallbacks, so the next try fetches again. */
  cacheable: boolean
}

export async function unfurl(rawUrl: string, deps: UnfurlDeps & { lookup: Lookup }): Promise<UnfurlResult> {
  const u = normalizeUrl(checkUrl(rawUrl))
  const match = matchProvider(u)
  const canonical = match?.url ?? u.href
  const key = cacheKey(canonical)
  const now = deps.now()

  const hit = await deps.cache.get(key).catch(() => null)
  if (hit && isFresh(hit, now)) return hit.result

  const get = (url: string, accept?: string) =>
    guardedFetch(url, { fetch: deps.fetch, lookup: deps.lookup, timeoutMs: deps.timeoutMs, maxBytes: deps.maxBytes, accept })
  const out = match ? await byProvider(match, get) : await generic(u, get)
  const result = UnfurlResult.parse(out.result)
  if (out.cacheable) {
    await deps.cache.set(key, { url: canonical, result, fetchedAt: now.toISOString() }).catch((e: unknown) => {
      console.warn(JSON.stringify({ severity: 'WARNING', message: 'unfurl cache write failed', error: String(e) }))
    })
  }
  return result
}

type Get = (url: string, accept?: string) => Promise<GuardedResponse>

const ok = (r: GuardedResponse) => r.status >= 200 && r.status < 300

function json(r: GuardedResponse): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(r.body))
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v : null)

async function byProvider(m: ProviderMatch, get: Get): Promise<Outcome> {
  switch (m.provider) {
    case 'youtube': {
      const fallback = m.kind === 'short' ? 'YouTube short' : 'YouTube video'
      const thumb = `https://i.ytimg.com/vi/${m.id}/hqdefault.jpg`
      return oembed(m, `https://www.youtube.com/oembed?url=${encodeURIComponent(m.url)}&format=json`, fallback, thumb, get)
    }
    case 'spotify':
      return oembed(m, `https://open.spotify.com/oembed?url=${encodeURIComponent(m.url)}`, `Spotify ${m.kind}`, null, get)
    case 'apple': {
      const page = await page_(m.url, get)
      const fallback = `Apple Music ${m.type === 'song' ? 'song' : m.kind === 'music-video' ? 'video' : m.kind}`
      const title = cleanText(page && meta(page, 'og:title', 'twitter:title')?.replace(/\s*(?:on|[-–])\s*Apple\s+Music\s*$/i, ''))
      return {
        result: {
          provider: 'apple',
          type: m.type,
          title: title ?? cleanText(page?.title?.replace(/\s*(?:on|[-–])\s*Apple\s+Music\s*$/i, '')) ?? fallback,
          thumb: page ? absoluteHttpUrl(meta(page, 'og:image', 'twitter:image'), m.url) : null,
          durationSec: page ? duration(page) : null,
          embedUrl: m.embedUrl,
          url: m.url,
        },
        cacheable: page !== null,
      }
    }
    case 'instagram': {
      // Instagram often answers bots with a login wall; then it's just a link out.
      const page = await page_(m.url, get)
      return {
        result: {
          provider: 'instagram',
          type: m.type,
          title: cleanText(page && meta(page, 'og:title', 'twitter:title')) ?? 'Instagram post',
          thumb: page ? absoluteHttpUrl(meta(page, 'og:image', 'twitter:image'), m.url) : null,
          durationSec: null,
          embedUrl: null,
          url: m.url,
        },
        cacheable: page !== null,
      }
    }
  }
}

async function oembed(m: ProviderMatch, endpoint: string, fallback: string, fallbackThumb: string | null, get: Get): Promise<Outcome> {
  let res: GuardedResponse | null = null
  try {
    res = await get(endpoint, 'application/json')
  } catch {
    res = null
  }
  if (res && res.status >= 400 && res.status < 500) {
    throw new UnfurlError('not_found', `That ${m.provider === 'youtube' ? 'video' : m.kind} is private or doesn't exist.`)
  }
  const data = res && ok(res) ? json(res) : null
  return {
    result: {
      provider: m.provider,
      type: m.type,
      title: cleanText(str(data?.title)) ?? fallback,
      thumb: absoluteHttpUrl(str(data?.thumbnail_url), endpoint) ?? fallbackThumb,
      durationSec: null,
      embedUrl: m.embedUrl,
      url: m.url,
    },
    cacheable: data !== null && typeof data.title === 'string',
  }
}

/** Fetches and parses an HTML page, or null when it can't be read (any reason). For optional enrichment only. */
async function page_(url: string, get: Get): Promise<PageMeta | null> {
  try {
    const r = await get(url)
    if (!ok(r) || !isHtml(r)) return null
    return parseHtml(decodeBody(r.body, r.headers.get('content-type')))
  } catch {
    return null
  }
}

const isHtml = (r: GuardedResponse) => /html|xml/i.test(r.headers.get('content-type') ?? 'text/html')

function meta(p: PageMeta, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = p.meta.get(k)
    if (v && v.trim()) return v
  }
  return null
}

function duration(p: PageMeta): number | null {
  const d = parseDuration(meta(p, 'og:video:duration', 'video:duration', 'music:duration', 'music:song:duration', 'og:audio:duration', 'duration'))
  return d !== null && d <= 86400 ? d : null
}

/** Any other page: Open Graph, then <title>, then the hostname. Guard refusals propagate (400). */
async function generic(u: URL, get: Get): Promise<Outcome> {
  const host = u.hostname.replace(/^www\./, '')
  const r = await get(u.href)
  const base = { provider: 'web' as const, type: 'note' as const, embedUrl: null, url: u.href }
  if (!ok(r) || !isHtml(r)) {
    return { result: { ...base, title: host, thumb: null, durationSec: null }, cacheable: ok(r) }
  }
  const p = parseHtml(decodeBody(r.body, r.headers.get('content-type')))
  return {
    result: {
      ...base,
      title: cleanText(meta(p, 'og:title', 'twitter:title')) ?? cleanText(p.title) ?? host,
      thumb: absoluteHttpUrl(meta(p, 'og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image'), r.url),
      durationSec: duration(p),
    },
    cacheable: true,
  }
}
