// A drill's link: whatever its owner pastes, understood, so as much as we can
// show plays or shows inside the app.
//  - In a player of the site's own (a sandboxed iframe): YouTube, Instagram,
//    TikTok, Vimeo, Loom, Facebook videos, and Google Drive files, folders,
//    Docs, Sheets and Slides.
//  - In the app's own player: a link straight to a video, photo or sound file
//    (Dropbox and Google Photos image links included).
//  - Anything else, a Google Photos album say (Google doesn't let other sites
//    show those), is a card that opens the link.
// Any https web link counts. Pure, so it is unit tested without a screen.
import type { ItemDoc, Provider } from '@8bit/shared'

export type FileKind = 'video' | 'image' | 'audio'

export interface DrillVideo {
  provider: Provider
  /** What it is, per provider: 'video' | 'short' for YouTube, 'reel' | 'p' for Instagram, 'doc' for Drive, … */
  kind: string
  id?: string
  /** The link as saved: tidy, without tracking bits where we know them. */
  url: string
  /** Shown in an iframe: the site's own player or preview. */
  embedUrl: string | null
  /** Shown in the app's own player. */
  file?: FileKind
  /** Taller than wide (Shorts, reels, TikToks) or a page (Docs). */
  /** wide 16:9, tall 9:16, page 3:4; player 4:3 (a 16:9 video with its site's bar above, as Drive draws it). */
  shape: 'wide' | 'tall' | 'page' | 'player'
  /** Where it's from, as people know it: "YouTube", "Google Drive", "example.com". */
  site: string
  /** For the tab and the button: Video, Photo, Sound, Doc or Link. */
  label: string
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'])

function youTube(u: URL, host: string): DrillVideo | null {
  const parts = u.pathname.split('/').filter(Boolean)
  let id: string | null = null
  let kind: 'video' | 'short' = 'video'
  if (host === 'youtu.be') id = parts[0] ?? null
  else if (YT_HOSTS.has(host)) {
    if (parts[0] === 'watch') id = u.searchParams.get('v')
    else if (parts[0] === 'shorts') {
      id = parts[1] ?? null
      kind = 'short'
    } else if (['embed', 'live', 'v', 'e'].includes(parts[0] ?? '')) id = parts[1] ?? null
  } else return null
  if (!id || !YT_ID.test(id)) return null
  const url = kind === 'short' ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`
  // Keep a start time (?t=90 or 1m30s), so a drill can point at the part that matters.
  const t = startSeconds(u.searchParams.get('t') ?? u.searchParams.get('start'))
  return {
    provider: 'youtube', kind, id,
    url: t ? `${url}${kind === 'short' ? '?' : '&'}t=${t}` : url,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0${t ? `&start=${t}` : ''}`,
    shape: kind === 'short' ? 'tall' : 'wide', site: 'YouTube', label: 'Video',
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

function instagram(u: URL, host: string): DrillVideo | null {
  if (host !== 'instagram.com' && host !== 'm.instagram.com') return null
  const parts = u.pathname.split('/').filter(Boolean)
  // /p/CODE, /reel/CODE, /reels/CODE, /tv/CODE, or the same after a /username prefix.
  const at = parts.findIndex((p) => p === 'p' || p === 'reel' || p === 'reels' || p === 'tv')
  if (at < 0 || at > 1) return null
  const id = parts[at + 1] ?? ''
  if (!/^[A-Za-z0-9_-]{5,64}$/.test(id)) return null
  const kind = parts[at] === 'p' ? 'p' : 'reel'
  const url = `https://www.instagram.com/${kind}/${id}/`
  // Instagram's own embed page, made to be shown on other sites.
  return { provider: 'instagram', kind, id, url, embedUrl: `${url}embed/`, shape: 'tall', site: 'Instagram', label: kind === 'p' ? 'Post' : 'Video' }
}

function tikTok(u: URL, host: string): DrillVideo | null {
  if (host !== 'tiktok.com' && host !== 'm.tiktok.com') return null
  // /@someone/video/ID, /@someone/photo/ID, /embed/v2/ID, /player/v1/ID
  const m = /\/(?:video|photo|embed\/v2|embed|player\/v1)\/(\d{8,25})/.exec(u.pathname)
  if (!m) return null
  const id = m[1]
  const user = /^\/(@[\w.-]+)\//.exec(u.pathname)?.[1]
  return {
    provider: 'tiktok', kind: 'video', id,
    url: user ? `https://www.tiktok.com/${user}/video/${id}` : `https://www.tiktok.com/embed/v2/${id}`,
    embedUrl: `https://www.tiktok.com/player/v1/${id}?rel=0`, shape: 'tall', site: 'TikTok', label: 'Video',
  }
}

function vimeo(u: URL, host: string): DrillVideo | null {
  if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return null
  const parts = u.pathname.split('/').filter(Boolean)
  const at = host === 'player.vimeo.com' ? (parts[0] === 'video' ? 1 : -1) : parts.findIndex((p) => /^\d+$/.test(p))
  const id = at >= 0 ? parts[at] : undefined
  if (!id || !/^\d{3,12}$/.test(id)) return null
  // An unlisted video carries its key: vimeo.com/ID/KEY or ?h=KEY.
  const key = u.searchParams.get('h') ?? (host === 'vimeo.com' && /^[0-9a-f]{6,20}$/.test(parts[at + 1] ?? '') ? parts[at + 1] : null)
  return {
    provider: 'vimeo', kind: 'video', id,
    url: key ? `https://vimeo.com/${id}/${key}` : `https://vimeo.com/${id}`,
    embedUrl: `https://player.vimeo.com/video/${id}?dnt=1${key ? `&h=${key}` : ''}`, shape: 'wide', site: 'Vimeo', label: 'Video',
  }
}

function loom(u: URL, host: string): DrillVideo | null {
  if (host !== 'loom.com') return null
  const m = /^\/(?:share|embed)\/([0-9a-f]{20,40})/.exec(u.pathname)
  if (!m) return null
  return { provider: 'loom', kind: 'video', id: m[1], url: `https://www.loom.com/share/${m[1]}`, embedUrl: `https://www.loom.com/embed/${m[1]}`, shape: 'wide', site: 'Loom', label: 'Video' }
}

function facebook(u: URL, host: string): DrillVideo | null {
  const fb = host === 'facebook.com' || host === 'm.facebook.com' || host === 'web.facebook.com'
  if (!(fb && /\/(videos|reel|watch)\b/.test(u.pathname)) && host !== 'fb.watch') return null
  const url = u.href
  const tall = u.pathname.includes('/reel')
  return {
    provider: 'facebook', kind: tall ? 'reel' : 'video', url,
    embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`,
    shape: tall ? 'tall' : 'wide', site: 'Facebook', label: 'Video',
  }
}

const DRIVE_ID = /^[A-Za-z0-9_-]{10,100}$/
const DOCS: Record<string, { kind: string; embed: string; label: string; site: string }> = {
  document: { kind: 'doc', embed: 'preview', label: 'Doc', site: 'Google Docs' },
  spreadsheets: { kind: 'sheet', embed: 'preview', label: 'Doc', site: 'Google Sheets' },
  presentation: { kind: 'slides', embed: 'embed', label: 'Slides', site: 'Google Slides' },
}

function google(u: URL, host: string): DrillVideo | null {
  const parts = u.pathname.split('/').filter(Boolean)
  if (host === 'drive.google.com') {
    // /file/d/ID/view, /open?id=ID, /uc?id=ID, /drive/folders/ID, /drive/u/0/folders/ID
    const file = parts[0] === 'file' && parts[1] === 'd' ? parts[2] : (parts[0] === 'open' || parts[0] === 'uc') ? u.searchParams.get('id') : null
    if (file && DRIVE_ID.test(file)) {
      return {
        provider: 'drive', kind: 'file', id: file, url: `https://drive.google.com/file/d/${file}/view`,
        embedUrl: `https://drive.google.com/file/d/${file}/preview`, shape: 'player', site: 'Google Drive', label: 'File',
      }
    }
    const at = parts.indexOf('folders')
    const folder = at >= 0 ? parts[at + 1] : null
    if (folder && DRIVE_ID.test(folder)) {
      return {
        provider: 'drive', kind: 'folder', id: folder, url: `https://drive.google.com/drive/folders/${folder}`,
        embedUrl: `https://drive.google.com/embeddedfolderview?id=${folder}#grid`, shape: 'page', site: 'Google Drive', label: 'Folder',
      }
    }
    return null
  }
  if (host === 'docs.google.com') {
    const doc = DOCS[parts[0] ?? '']
    const id = parts[1] === 'd' ? parts[2] : undefined
    if (!doc || !id || !DRIVE_ID.test(id)) return null
    return {
      provider: 'drive', kind: doc.kind, id, url: `https://docs.google.com/${parts[0]}/d/${id}/edit`,
      embedUrl: `https://docs.google.com/${parts[0]}/d/${id}/${doc.embed}`, shape: doc.kind === 'slides' ? 'wide' : 'page', site: doc.site, label: doc.label,
    }
  }
  // Google Photos: an image's own address (Copy image address) shows here;
  // a shared photo or album page can only open in Google Photos.
  if (host === 'lh3.googleusercontent.com' || host.endsWith('.googleusercontent.com')) {
    return { provider: 'photos', kind: 'image', url: u.href, embedUrl: null, file: 'image', shape: 'wide', site: 'Google Photos', label: 'Photo' }
  }
  if (host === 'photos.app.goo.gl' || host === 'photos.google.com') {
    return { provider: 'photos', kind: 'share', url: u.href, embedUrl: null, shape: 'wide', site: 'Google Photos', label: 'Photo' }
  }
  return null
}

const EXT: Record<string, FileKind> = {
  mp4: 'video', m4v: 'video', webm: 'video', mov: 'video', ogv: 'video',
  jpg: 'image', jpeg: 'image', png: 'image', gif: 'image', webp: 'image', avif: 'image',
  mp3: 'audio', m4a: 'audio', aac: 'audio', wav: 'audio', ogg: 'audio', oga: 'audio', opus: 'audio', flac: 'audio',
}
const LABEL: Record<FileKind, string> = { video: 'Video', image: 'Photo', audio: 'Sound' }

/** A link straight to a file: its kind, from the name's ending. */
export function fileKind(pathname: string): FileKind | null {
  const ext = /\.([a-z0-9]{2,5})$/i.exec(pathname)?.[1]?.toLowerCase()
  return (ext && EXT[ext]) || null
}

function directFile(u: URL, host: string): DrillVideo | null {
  const kind = fileKind(u.pathname)
  if (!kind) return null
  let url = u.href
  // Dropbox: ?dl=0 is a page about the file; ?raw=1 is the file itself.
  if (host === 'dropbox.com') {
    const raw = new URL(u.href)
    raw.searchParams.delete('dl')
    raw.searchParams.set('raw', '1')
    url = raw.href
  }
  return { provider: 'file', kind, url, embedUrl: null, file: kind, shape: 'wide', site: host, label: LABEL[kind] }
}

/** The link as a URL we can use: https only, a real host name, no sign-in details in it. */
function asUrl(raw: string): URL | null {
  const s = raw.trim()
  if (!s || /\s/.test(s)) return null
  let u: URL
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`)
  } catch {
    return null
  }
  if (u.protocol === 'http:') u.protocol = 'https:'
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null
  // A name with a dot and a top-level domain of letters: no localhost, no bare IP addresses.
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)) return null
  if (u.href.length > 2048) return null
  return u
}

/** What a drill's link shows, or null when it isn't an https web link at all. */
export function parseVideo(raw: string | undefined | null): DrillVideo | null {
  const u = raw ? asUrl(raw) : null
  if (!u) return null
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  return (
    youTube(u, host) ?? instagram(u, host) ?? tikTok(u, host) ?? vimeo(u, host) ?? loom(u, host) ?? facebook(u, host)
    ?? google(u, host) ?? directFile(u, host)
    ?? { provider: 'web', kind: 'link', url: u.href, embedUrl: null, shape: 'wide', site: host, label: 'Link' }
  )
}

/** A drill's link, if it has one. */
export function videoOf(item: Pick<ItemDoc, 'url'> | null | undefined): DrillVideo | null {
  return parseVideo(item?.url)
}
