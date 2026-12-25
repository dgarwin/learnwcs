// Drill videos: the link a drill's owner pastes, understood. YouTube (videos
// and Shorts) plays inside the app; Instagram (reels and posts) can't be
// embedded, so it opens in Instagram. Any other link isn't a drill video.
// Pure, so it is unit tested without a screen.
import type { ItemDoc } from '@8bit/shared'

export type DrillVideo =
  | { provider: 'youtube'; kind: 'video' | 'short'; id: string; url: string; embedUrl: string }
  | { provider: 'instagram'; kind: 'p' | 'reel'; id: string; url: string; embedUrl: null }

const YT_ID = /^[A-Za-z0-9_-]{11}$/
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'])

function youTube(u: URL): DrillVideo | null {
  const host = u.hostname.toLowerCase()
  const parts = u.pathname.split('/').filter(Boolean)
  let id: string | null = null
  let kind: 'video' | 'short' = 'video'
  if (host === 'youtu.be' || host === 'www.youtu.be') id = parts[0] ?? null
  else if (YT_HOSTS.has(host)) {
    if (parts[0] === 'watch') id = u.searchParams.get('v')
    else if (parts[0] === 'shorts') {
      id = parts[1] ?? null
      kind = 'short'
    } else if (['embed', 'live', 'v', 'e'].includes(parts[0] ?? '')) id = parts[1] ?? null
  }
  if (!id || !YT_ID.test(id)) return null
  const url = kind === 'short' ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`
  // Keep a start time (?t=90 or 1m30s), so a drill can point at the part that matters.
  const t = startSeconds(u.searchParams.get('t') ?? u.searchParams.get('start'))
  return {
    provider: 'youtube', kind, id,
    url: t ? `${url}${kind === 'short' ? '?' : '&'}t=${t}` : url,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0${t ? `&start=${t}` : ''}`,
  }
}

/** "90", "90s", "1m30s", "1h2m3s" → seconds; anything else → 0. */
export function startSeconds(raw: string | null): number {
  if (!raw) return 0
  if (/^\d+s?$/.test(raw)) return parseInt(raw, 10)
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw)
  if (!m || !raw) return 0
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
}

function instagram(u: URL): DrillVideo | null {
  const host = u.hostname.toLowerCase()
  if (host !== 'instagram.com' && host !== 'www.instagram.com' && host !== 'm.instagram.com') return null
  const parts = u.pathname.split('/').filter(Boolean)
  // /p/CODE, /reel/CODE, /reels/CODE, /tv/CODE, or the same after a /username prefix.
  const at = parts.findIndex((p) => p === 'p' || p === 'reel' || p === 'reels' || p === 'tv')
  if (at < 0 || at > 1) return null
  const id = parts[at + 1] ?? ''
  if (!/^[A-Za-z0-9_-]{5,64}$/.test(id)) return null
  const kind = parts[at] === 'p' ? 'p' : 'reel'
  return { provider: 'instagram', kind, id, url: `https://www.instagram.com/${kind}/${id}/`, embedUrl: null }
}

/** The video a link points at, or null for anything that isn't one we can show. */
export function parseVideo(raw: string | undefined | null): DrillVideo | null {
  const s = raw?.trim()
  if (!s) return null
  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    return null
  }
  return youTube(u) ?? instagram(u)
}

/** A drill's video, if it has one. */
export function videoOf(item: Pick<ItemDoc, 'url'> | null | undefined): DrillVideo | null {
  return parseVideo(item?.url)
}
