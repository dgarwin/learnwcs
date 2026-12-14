// Embed URLs for the media player, derived from an item's link. A copy of the
// server's pure parser (services/api/src/unfurl/providers.ts), so the client
// never imports server code; services/api/test/unfurl/parity.test.ts checks
// that the two agree on every case.
import type { ItemType } from '@8bit/shared'

export type ProviderMatch =
  | { provider: 'youtube'; kind: 'video' | 'short'; id: string; type: 'video'; url: string; embedUrl: string }
  | { provider: 'spotify'; kind: SpotifyKind; id: string; type: ItemType; url: string; embedUrl: string }
  | { provider: 'apple'; kind: AppleKind; type: ItemType; url: string; embedUrl: string }
  | { provider: 'instagram'; kind: 'p' | 'reel'; id: string; type: 'video'; url: string; embedUrl: null }

const TRACKING = /^(utm_.+|si|fbclid|gclid|dclid|gbraid|wbraid|msclkid|igsh|igshid|mc_cid|mc_eid|_hsenc|_hsmi|yclid)$/i

/** Drops the fragment and tracking parameters (utm_*, si, fbclid, …), so the same link shares one cache entry. */
export function normalizeUrl(u: URL): URL {
  const out = new URL(u.href)
  out.hash = ''
  for (const k of [...out.searchParams.keys()]) if (TRACKING.test(k)) out.searchParams.delete(k)
  if ([...out.searchParams.keys()].length === 0) out.search = ''
  return out
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'])

export function matchYouTube(u: URL): ProviderMatch | null {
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
  return { provider: 'youtube', kind, id, type: 'video', url, embedUrl: `https://www.youtube-nocookie.com/embed/${id}` }
}

export type SpotifyKind = 'track' | 'album' | 'playlist' | 'episode' | 'show' | 'artist'
const SPOTIFY_TYPE: Record<SpotifyKind, ItemType> = {
  track: 'song',
  episode: 'song',
  album: 'playlist',
  playlist: 'playlist',
  show: 'playlist',
  artist: 'playlist',
}

export function matchSpotify(u: URL): ProviderMatch | null {
  if (u.hostname.toLowerCase() !== 'open.spotify.com') return null
  const parts = u.pathname.split('/').filter(Boolean)
  if (/^intl-[a-z-]+$/i.test(parts[0] ?? '')) parts.shift()
  if (parts[0] === 'embed') parts.shift()
  const kind = parts[0] as SpotifyKind
  const id = parts[1] ?? ''
  if (!Object.hasOwn(SPOTIFY_TYPE, kind ?? '') || !/^[A-Za-z0-9]{22}$/.test(id)) return null
  return {
    provider: 'spotify',
    kind,
    id,
    type: SPOTIFY_TYPE[kind],
    url: `https://open.spotify.com/${kind}/${id}`,
    embedUrl: `https://open.spotify.com/embed/${kind}/${id}`,
  }
}

export type AppleKind = 'song' | 'album' | 'playlist' | 'music-video'
const APPLE_TYPE: Record<AppleKind, ItemType> = { song: 'song', album: 'playlist', playlist: 'playlist', 'music-video': 'video' }

export function matchApple(u: URL): ProviderMatch | null {
  const host = u.hostname.toLowerCase()
  if (host !== 'music.apple.com' && host !== 'embed.music.apple.com') return null
  const parts = u.pathname.split('/').filter(Boolean)
  const [cc, rawKind, ...rest] = parts
  if (!cc || !/^[a-z]{2}$/i.test(cc) || !(rawKind && Object.hasOwn(APPLE_TYPE, rawKind)) || rest.length < 1 || rest.length > 2) return null
  const kind = rawKind as AppleKind
  const id = rest[rest.length - 1]
  const slug = rest.length === 2 ? rest[0] : null
  if (!/^(\d+|pl\.[A-Za-z0-9_-]+)$/.test(id) || (slug !== null && !/^[\w%.~-]+$/.test(slug))) return null
  const track = u.searchParams.get('i')
  const i = kind === 'album' && track && /^\d+$/.test(track) ? track : null
  const path = `/${cc.toLowerCase()}/${kind}/${slug ? `${slug}/` : ''}${id}${i ? `?i=${i}` : ''}`
  return {
    provider: 'apple',
    kind,
    type: i ? 'song' : APPLE_TYPE[kind],
    url: `https://music.apple.com${path}`,
    embedUrl: `https://embed.music.apple.com${path}`,
  }
}

export function matchInstagram(u: URL): ProviderMatch | null {
  const host = u.hostname.toLowerCase()
  if (host !== 'instagram.com' && host !== 'www.instagram.com' && host !== 'm.instagram.com') return null
  const parts = u.pathname.split('/').filter(Boolean)
  // /p/CODE, /reel/CODE, /reels/CODE, /tv/CODE, or the same after a /username prefix.
  const at = parts.findIndex((p) => p === 'p' || p === 'reel' || p === 'reels' || p === 'tv')
  if (at < 0 || at > 1) return null
  const id = parts[at + 1] ?? ''
  if (!/^[A-Za-z0-9_-]{5,64}$/.test(id)) return null
  const kind = parts[at] === 'p' ? 'p' : 'reel'
  return { provider: 'instagram', kind, id, type: 'video', url: `https://www.instagram.com/${kind}/${id}/`, embedUrl: null }
}

/** The provider a link belongs to, or null for any other page. */
export function matchProvider(u: URL): ProviderMatch | null {
  return matchYouTube(u) ?? matchSpotify(u) ?? matchApple(u) ?? matchInstagram(u)
}

/** The iframe src for a link, or null when it can only be linked out to (Instagram, any other page). */
export function embedUrlFor(url: string | undefined): string | null {
  if (!url) return null
  try {
    return matchProvider(new URL(url))?.embedUrl ?? null
  } catch {
    return null
  }
}

/** The full match for a link, or null. */
export function matchUrl(url: string | undefined): ProviderMatch | null {
  if (!url) return null
  try {
    return matchProvider(new URL(url))
  } catch {
    return null
  }
}

/** 95 → "1:35". */
export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
