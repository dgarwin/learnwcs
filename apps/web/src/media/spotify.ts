// A drill's song: a Spotify track, album or playlist. People paste whatever
// Spotify's Share button gives them; it's kept as the plain open.spotify.com
// link (no tracking bits), which opens in the Spotify app on a phone.

/** What a stored song link looks like (the shared schema and the Firestore rules say the same). */
export const SONG_URL = /^https:\/\/open\.spotify\.com\/(track|album|playlist)\/[A-Za-z0-9]{22}$/

export type SongKind = 'track' | 'album' | 'playlist'

/** "https://open.spotify.com/intl-de/track/ID?si=…", "spotify:track:ID" → the tidy link; null if it isn't one. */
export function parseSong(raw: string | undefined | null): { url: string; kind: SongKind } | null {
  const s = (raw ?? '').trim()
  if (!s) return null
  const uri = /^spotify:(track|album|playlist):([A-Za-z0-9]{22})$/.exec(s)
  if (uri) return { kind: uri[1] as SongKind, url: `https://open.spotify.com/${uri[1]}/${uri[2]}` }
  let u: URL
  try {
    u = new URL(s)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.hostname !== 'open.spotify.com') return null
  const m = /^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?(track|album|playlist)\/([A-Za-z0-9]{22})\/?$/i.exec(u.pathname)
  if (!m) return null
  const kind = m[1].toLowerCase() as SongKind
  return { kind, url: `https://open.spotify.com/${kind}/${m[2]}` }
}

/** Spotify's player for a link, to show in the app; null for anything not on Spotify. */
export function spotifyEmbed(raw: string | undefined | null): string | null {
  const s = parseSong(raw)
  return s ? s.url.replace('https://open.spotify.com/', 'https://open.spotify.com/embed/') : null
}

/** Spotify itself, for "Open Spotify" when a drill has no song: the app on a phone, the web player elsewhere. */
export const SPOTIFY_HOME = 'https://open.spotify.com/'

/** A playlist link as kept: Spotify's tidied, any other https link as typed; null if it isn't a web link. */
export function playlistUrl(raw: string): string | null {
  const s = raw.trim()
  const spotify = parseSong(s)
  if (spotify) return spotify.url
  try {
    const u = new URL(s)
    return u.protocol === 'https:' && /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname) && s.length <= 2048 ? s : null
  } catch {
    return null
  }
}
