import { MAX_SOCIAL_LINKS, SocialLink } from '@8bit/shared'

export { MAX_SOCIAL_LINKS }

const SITES: [RegExp, string][] = [
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)(facebook\.com|fb\.com)$/, 'Facebook'],
  [/(^|\.)(x\.com|twitter\.com)$/, 'X'],
  [/(^|\.)threads\.(net|com)$/, 'Threads'],
  [/(^|\.)bsky\.app$/, 'Bluesky'],
  [/(^|\.)linktr\.ee$/, 'Linktree'],
  [/(^|\.)spotify\.com$/, 'Spotify'],
  [/(^|\.)soundcloud\.com$/, 'SoundCloud'],
]

/** What a link button says: the site's name, and the @name when the link has one. */
export function linkLabel(url: string): string {
  let u: URL
  try { u = new URL(url) } catch { return url }
  const host = u.hostname.replace(/^www\./, '')
  const site = SITES.find(([re]) => re.test(host))?.[1]
  if (!site) return host
  const first = u.pathname.split('/').filter(Boolean)[0]
  const name = first && /^@?[\w.]{2,40}$/.test(first) && !['watch', 'channel', 'c', 'user', 'profile.php', 'share', 'p', 'reel'].includes(first) ? first.replace(/^@/, '') : ''
  return name ? `${site} @${name}` : site
}

/**
 * Turns what was typed into a link, or null if it isn't one: "instagram.com/maya"
 * gets https:// added; an http:// link becomes https://.
 */
export function normalizeLink(raw: string): string | null {
  const t = raw.trim()
  if (!t) return null
  const withScheme = /^https?:\/\//i.test(t) ? t.replace(/^http:\/\//i, 'https://') : `https://${t}`
  try {
    const u = new URL(withScheme)
    if (u.protocol !== 'https:' || u.username || u.password) return null
    const s = u.toString().replace(/\/$/, u.pathname === '/' && !u.search && !u.hash ? '' : '/')
    return SocialLink.safeParse(s).success ? s : null
  } catch {
    return null
  }
}
