// GET /song?url=<Spotify link>: the song's name, for the drill's Spotify
// button. Asked of Spotify's public oEmbed (no key), here rather than from the
// browser, so a dancer's phone only talks to Spotify when they tap the button.
// Names barely change, so they're kept in memory and cached for a day.
import { Hono } from 'hono'
import { SongUrl, type SongRes } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import type { Env } from '../http.ts'

const KEEP = 2000
const names = new Map<string, string | null>()

export function songRoutes(fetcher: () => typeof fetch) {
  return new Hono<Env>().get('/song', async (c) => {
    const url = SongUrl.safeParse(c.req.query('url'))
    if (!url.success) throw new HttpError('bad_request', 'not a Spotify song link')
    let title = names.get(url.data)
    if (title === undefined) {
      title = await lookUp(fetcher(), url.data)
      if (names.size >= KEEP) names.delete(names.keys().next().value as string)
      names.set(url.data, title)
    }
    c.header('cache-control', 'public, max-age=86400')
    return c.json({ title } satisfies SongRes)
  })
}

async function lookUp(f: typeof fetch, url: string): Promise<string | null> {
  try {
    const res = await f(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(4000) })
    if (!res.ok) return null
    const json = (await res.json()) as { title?: unknown }
    return typeof json.title === 'string' && json.title.trim() ? json.title.trim().slice(0, 200) : null
  } catch {
    return null
  }
}

/** Tests: forget what was looked up. */
export function forgetSongs() {
  names.clear()
}
