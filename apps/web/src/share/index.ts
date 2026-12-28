// Share pictures from the og service (services/og), for the dance card (S8),
// the studio and the share board (S24). WS-ONBOARD and WS-RANKS call these.
//
//   prefetchCard(handle)            on screen mount, so the PNG is ready before the tap
//   sharePicture(cardRequest(..))   on tap: the share sheet with the picture and link,
//                                   else the link, else the link copied
//   savePicture(cardRequest(..))    Save image
// The screens use these through <ShareButtons> (ui/ShareButtons.tsx).
//
// Safari only allows navigator.share() close to the tap, so fetch the picture
// ahead of time with the prefetch helpers; the share call then awaits a
// promise that has already settled.
import { shareWhat, track } from '../analytics/activity.ts'
import type { BoardScope } from '../data/client.ts'

export type ShareSize = 'link' | 'story'

/** The public site, used in links people send to each other. */
export const PUBLIC_ORIGIN: string = (import.meta.env.VITE_PUBLIC_ORIGIN as string | undefined) ?? 'https://trainwcs.com'

const png = (kind: string, id: string, size: ShareSize) => `/img/${kind}/${encodeURIComponent(id)}.png?size=${size}`

/** Same-origin URLs of the pictures (Hosting rewrites /img/** to the og service). */
export const cardImageUrl = (handle: string, size: ShareSize = 'story') => png('card', handle.toLowerCase(), size)
/** WS-LAUNCH: studios by handle (public, like the card), never by uid. */
export const studioImageUrl = (handle: string, size: ShareSize = 'story') => png('studio', handle.toLowerCase(), size)
export const eventImageUrl = (eventId: string, size: ShareSize = 'link') => png('event', eventId, size)
/** A shared drill or collection's picture, drawn from the link's own copy (shares/{id}). */
export const sharedImageUrl = (shareId: string, size: ShareSize = 'story') => png('shared', shareId, size)

/**
 * The og service's board id: `friends` becomes `friends-<shareId>`. WS-LAUNCH:
 * the share id is the opaque one from DataClient.shareBoardKey() (the api's
 * POST /share/ids), never a uid, so a friends list can't be read by guessing.
 * The option keeps its old name, `uid`, for the callers.
 */
export function boardImageId(scope: BoardScope, uid?: string): string {
  if (scope !== 'friends' && scope !== 'local') return scope
  if (!uid) throw new Error(`the ${scope} board needs its share id`)
  return `${scope}-${uid}`
}
export const boardImageUrl = (scope: BoardScope, opts: { uid?: string; size?: ShareSize } = {}) =>
  png('board', boardImageId(scope, opts.uid), opts.size ?? 'story')

/**
 * "Me": your practice this month, by the same opaque share id as your friends
 * board, as of `day` (your local today, so the month and week are yours).
 */
export const meImageUrl = (shareId: string, day: string, size: ShareSize = 'story') => `${png('me', shareId, size)}&day=${day}`

/** Public links (these unfurl with the og tags). */
export const profileLink = (handle: string) => `${PUBLIC_ORIGIN}/u/${handle.toLowerCase()}`
export const eventLink = (eventId: string) => `${PUBLIC_ORIGIN}/e/${encodeURIComponent(eventId)}`

export type ShareOutcome = 'shared' | 'shared-link' | 'copied' | 'downloaded' | 'cancelled' | 'failed'

export interface ShareRequest {
  /** The picture's URL (one of the builders above), fetched ahead with prefetchImage. */
  image?: string
  /** Or the picture itself, drawn in the page. */
  file?: File
  /** The link that goes with it. */
  url: string
  title: string
  text?: string
  /** The file name for the PNG. */
  filename: string
}

const files = new Map<string, { at: number; p: Promise<File | undefined> }>()
/** How long a fetched picture is reused: long enough for prefetch-then-tap, short enough that a new look shows. */
const FRESH_MS = 30_000

/** Forgets fetched pictures (another account signed in). */
export function clearSharePictures(): void {
  files.clear()
}

/** Starts fetching a picture as a File; calls with the same URL within FRESH_MS reuse it. Never rejects. */
export function prefetchImage(image: string, filename: string): Promise<File | undefined> {
  const hit = files.get(image)
  let p = hit && Date.now() - hit.at < FRESH_MS ? hit.p : undefined
  if (!p) {
    p = fetch(image)
      .then(async (res) => (res.ok ? new File([await res.blob()], filename, { type: 'image/png' }) : undefined))
      .catch(() => undefined)
      .then((f) => {
        if (!f) files.delete(image) // try again next time
        return f
      })
    files.set(image, { at: Date.now(), p })
  }
  return p
}

const isAbort = (err: unknown) => (err as { name?: string } | null)?.name === 'AbortError'

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** A picture is only worth sharing if it really is a PNG (not, say, an error page). */
export async function isPng(f: Blob | undefined): Promise<boolean> {
  if (!f || f.size < 8) return false
  try {
    const head = new Uint8Array(await f.slice(0, 8).arrayBuffer())
    return PNG_MAGIC.every((b, i) => head[i] === b)
  } catch {
    return false
  }
}

/** What the browser can do; tests pass their own. */
export interface ShareEnv {
  share?: (data: ShareData) => Promise<void>
  canShare?: (data: ShareData) => boolean
  copy?: (text: string) => Promise<void>
  /** The picture for a request (default: the prefetched one). */
  picture?: (req: ShareRequest) => Promise<File | undefined>
}

function browserEnv(): ShareEnv {
  const nav = typeof navigator === 'undefined' ? undefined : navigator
  return {
    share: nav?.share ? (d) => nav.share(d) : undefined,
    canShare: nav?.canShare ? (d) => nav.canShare(d) : undefined,
    copy: nav?.clipboard?.writeText ? (t) => nav.clipboard.writeText(t) : undefined,
  }
}

const pictureOf = (req: ShareRequest, env: ShareEnv): Promise<File | undefined> =>
  req.file ? Promise.resolve(req.file) : env.picture ? env.picture(req).catch(() => undefined) : req.image ? prefetchImage(req.image, req.filename) : Promise.resolve(undefined)

function download(file: File | undefined, image: string | undefined, filename: string): boolean {
  const href = file ? URL.createObjectURL(file) : image
  if (!href) return false
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  a.rel = 'noopener'
  document.body.append(a)
  a.click()
  a.remove()
  if (file) setTimeout(() => URL.revokeObjectURL(href), 10_000)
  return true
}

/**
 * Share, the one way every share screen shares: the phone's share sheet with
 * the picture and the link; else the sheet with just the link; else the link
 * copied. Safari needs the picture ready before the tap, so prefetch it (or
 * pass a drawn `file`).
 */
export async function sharePicture(req: ShareRequest, env: ShareEnv = browserEnv()): Promise<ShareOutcome> {
  const out = await sharePictureInner(req, env)
  if (out === 'shared' || out === 'shared-link' || out === 'copied') track('share', { what: shareWhat(req.url) })
  return out
}

async function sharePictureInner(req: ShareRequest, env: ShareEnv): Promise<ShareOutcome> {
  const file = await pictureOf(req, env)
  const base = { title: req.title, text: req.text, url: req.url }
  try {
    if (env.share) {
      if (file && (await isPng(file)) && env.canShare?.({ files: [file] })) {
        await env.share({ ...base, files: [file] })
        return 'shared'
      }
      await env.share(base)
      return 'shared-link'
    }
  } catch (err) {
    if (isAbort(err)) return 'cancelled'
    // Not allowed here (a desktop browser, an iframe): copy the link instead.
  }
  if (!env.copy) return 'failed'
  try {
    await env.copy(req.url)
    return 'copied'
  } catch {
    return 'failed'
  }
}

/** Save image, the one way every share screen saves: downloads the picture (the phone saves it or opens it to save). */
export async function savePicture(req: ShareRequest, env: ShareEnv = {}): Promise<ShareOutcome> {
  const file = await pictureOf(req, env)
  return download(file, req.image, req.filename) ? 'downloaded' : 'failed'
}

/** The share sheet with just a link, else the link copied. */
export async function shareLink(req: { url: string; title: string; text?: string }, env: ShareEnv = browserEnv()): Promise<ShareOutcome> {
  return sharePicture({ ...req, filename: '' }, { ...env, canShare: () => false })
}

/** What each outcome says under the buttons. */
export const SHARE_OUTCOME_TEXT: Record<ShareOutcome, string> = {
  shared: 'Shared. Thanks for spreading the dance!',
  'shared-link': 'Link shared.',
  copied: 'Link copied. Paste it anywhere.',
  downloaded: 'Saved. Look in your photos or downloads.',
  cancelled: '',
  failed: 'Couldn’t share from this browser. Save the image instead.',
}

/** Someone's dance card (story size) with their /u/ link. */
export const cardRequest = (handle: string): ShareRequest => ({
  image: cardImageUrl(handle, 'story'),
  url: profileLink(handle),
  title: 'WCS Trainer',
  text: 'Add me on WCS Trainer',
  filename: `wcstrainer-${handle.toLowerCase()}.png`,
})
export const prefetchCard = (handle: string) => prefetchImage(cardImageUrl(handle, 'story'), cardRequest(handle).filename)

/** Your studio with your /u/ link; `text` overrides the line (after a practice session). */
export const studioRequest = (handle: string, text = 'Come visit my studio on WCS Trainer'): ShareRequest => ({
  image: studioImageUrl(handle, 'story'),
  url: profileLink(handle),
  title: 'WCS Trainer',
  text,
  filename: `wcstrainer-${handle.toLowerCase()}-studio.png`,
})
export const prefetchStudio = (handle: string) => prefetchImage(studioImageUrl(handle, 'story'), studioRequest(handle).filename)

/** A board. For the friends board pass `uid` (the share id) and `handle` (the link to send). */
export const boardRequest = (scope: BoardScope, opts: { uid?: string; handle?: string; size?: ShareSize } = {}): ShareRequest => ({
  image: boardImageUrl(scope, { uid: opts.uid, size: opts.size ?? 'story' }),
  url: opts.handle ? profileLink(opts.handle) : `${PUBLIC_ORIGIN}/`,
  title: 'WCS Trainer',
  text: 'Our training days on WCS Trainer. Join our crew!',
  filename: `wcstrainer-board-${boardImageId(scope, opts.uid).replace(/[^a-z0-9_-]/gi, '-')}.png`,
})
export const ME_FILENAME = 'wcstrainer-my-practice.png'

/** Your practice picture (Share your board, Me) with your /u/ link. */
export const meRequest = (shareId: string, handle: string, day: string, text = 'My practice on WCS Trainer. Practice with me!'): ShareRequest => ({
  image: meImageUrl(shareId, day),
  url: profileLink(handle),
  title: 'WCS Trainer',
  text,
  filename: ME_FILENAME,
})
export const prefetchBoard = (scope: BoardScope, opts: { uid?: string; handle?: string; size?: ShareSize } = {}) => {
  const r = boardRequest(scope, opts)
  return prefetchImage(r.image!, r.filename)
}
