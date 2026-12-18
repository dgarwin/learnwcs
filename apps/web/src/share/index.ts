// Share pictures from the og service (services/og), for the dance card (S8),
// the studio and the share board (S24). WS-ONBOARD and WS-RANKS call these.
//
//   prefetchCard(handle)   on screen mount, so the PNG is ready before the tap
//   shareCard(handle)      on tap: share sheet with the story PNG and the link,
//                          else share the link, else download the PNG
//
// Safari only allows navigator.share() close to the tap, so fetch the picture
// ahead of time with the prefetch helpers; the share call then awaits a
// promise that has already settled.
import type { BoardScope } from '../data/client.ts'

export type ShareSize = 'link' | 'story'

/** The public site, used in links people send to each other. */
export const PUBLIC_ORIGIN: string = (import.meta.env.VITE_PUBLIC_ORIGIN as string | undefined) ?? 'https://8bitwcs.com'

const png = (kind: string, id: string, size: ShareSize) => `/img/${kind}/${encodeURIComponent(id)}.png?size=${size}`

/** Same-origin URLs of the pictures (Hosting rewrites /img/** to the og service). */
export const cardImageUrl = (handle: string, size: ShareSize = 'story') => png('card', handle.toLowerCase(), size)
/** WS-LAUNCH: studios by handle (public, like the card), never by uid. */
export const studioImageUrl = (handle: string, size: ShareSize = 'story') => png('studio', handle.toLowerCase(), size)
export const eventImageUrl = (eventId: string, size: ShareSize = 'link') => png('event', eventId, size)

/**
 * The og service's board id: `friends` becomes `friends-<shareId>`. WS-LAUNCH:
 * the share id is the opaque one from DataClient.shareBoardKey() (the api's
 * POST /share/ids), never a uid, so a friends list can't be read by guessing.
 * The option keeps its old name, `uid`, for the callers.
 */
export function boardImageId(scope: BoardScope, uid?: string): string {
  if (scope !== 'friends') return scope
  if (!uid) throw new Error('the friends board needs its share id')
  return `friends-${uid}`
}
export const boardImageUrl = (scope: BoardScope, opts: { uid?: string; size?: ShareSize } = {}) =>
  png('board', boardImageId(scope, opts.uid), opts.size ?? 'story')

/** Public links (these unfurl with the og tags). */
export const profileLink = (handle: string) => `${PUBLIC_ORIGIN}/u/${handle.toLowerCase()}`
export const eventLink = (eventId: string) => `${PUBLIC_ORIGIN}/e/${encodeURIComponent(eventId)}`

export type ShareOutcome = 'shared' | 'shared-link' | 'downloaded' | 'cancelled'

export interface ShareRequest {
  /** The picture's URL (one of the builders above). */
  image: string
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

function download(file: File | undefined, image: string, filename: string) {
  const a = document.createElement('a')
  const href = file ? URL.createObjectURL(file) : image
  a.href = href
  a.download = filename
  a.rel = 'noopener'
  document.body.append(a)
  a.click()
  a.remove()
  if (file) setTimeout(() => URL.revokeObjectURL(href), 10_000)
}

/** Downloads a picture (the phone saves it or opens it to save). */
export async function savePicture(image: string, filename: string): Promise<'downloaded'> {
  download(await prefetchImage(image, filename), image, filename)
  return 'downloaded'
}

/** The share sheet with just a link, else the link copied. */
export async function shareLink(req: { url: string; title: string; text?: string }): Promise<'shared-link' | 'copied' | 'cancelled' | 'failed'> {
  const nav = typeof navigator === 'undefined' ? undefined : navigator
  try {
    if (nav?.share) {
      await nav.share(req)
      return 'shared-link'
    }
  } catch (err) {
    if (isAbort(err)) return 'cancelled'
  }
  try {
    await nav?.clipboard?.writeText(req.url)
    return nav?.clipboard ? 'copied' : 'failed'
  } catch {
    return 'failed'
  }
}

/** The share sheet with the picture, else with just the link, else a download. */
export async function sharePicture(req: ShareRequest): Promise<ShareOutcome> {
  const file = await prefetchImage(req.image, req.filename)
  const nav = typeof navigator === 'undefined' ? undefined : navigator
  const base = { title: req.title, text: req.text, url: req.url }
  try {
    if (file && nav?.share && nav.canShare?.({ files: [file] })) {
      await nav.share({ ...base, files: [file] })
      return 'shared'
    }
    if (nav?.share) {
      await nav.share(base)
      return 'shared-link'
    }
  } catch (err) {
    if (isAbort(err)) return 'cancelled'
    // NotAllowedError and friends: fall through to the download.
  }
  download(file, req.image, req.filename)
  return 'downloaded'
}

const cardRequest = (handle: string): ShareRequest => ({
  image: cardImageUrl(handle, 'story'),
  url: profileLink(handle),
  title: '8 Bit WCS',
  text: 'Add me on 8 Bit WCS',
  filename: `8bitwcs-${handle.toLowerCase()}.png`,
})

export const prefetchCard = (handle: string) => prefetchImage(cardImageUrl(handle, 'story'), cardRequest(handle).filename)
/** Shares someone's dance card (story size) with their /u/ link. */
export const shareCard = (handle: string) => sharePicture(cardRequest(handle))

const studioRequest = (_uid: string, handle: string): ShareRequest => ({
  image: studioImageUrl(handle, 'story'),
  url: profileLink(handle),
  title: '8 Bit WCS',
  text: 'Come visit my studio on 8 Bit WCS',
  filename: `8bitwcs-${handle.toLowerCase()}-studio.png`,
})
export const prefetchStudio = (uid: string, handle: string) => prefetchImage(studioImageUrl(handle, 'story'), studioRequest(uid, handle).filename)
export const shareStudio = (uid: string, handle: string) => sharePicture(studioRequest(uid, handle))
export const saveStudio = (uid: string, handle: string) => savePicture(studioImageUrl(handle, 'story'), studioRequest(uid, handle).filename)
export const shareStudioLink = (uid: string, handle: string) => shareLink(studioRequest(uid, handle))
/** After a practice session: the studio picture, with a line about the practice and the /u/ link. */
export const shareSession = (handle: string, text: string) => sharePicture({ ...studioRequest('', handle), text })

const boardRequest = (scope: BoardScope, opts: { uid?: string; handle?: string; size?: ShareSize }): ShareRequest => ({
  image: boardImageUrl(scope, { uid: opts.uid, size: opts.size ?? 'story' }),
  url: opts.handle ? profileLink(opts.handle) : `${PUBLIC_ORIGIN}/`,
  title: '8 Bit WCS',
  text: 'Our training days on 8 Bit WCS',
  filename: `8bitwcs-board-${boardImageId(scope, opts.uid).replace(/[^a-z0-9_-]/gi, '-')}.png`,
})
/** For the friends board pass `uid` (whose crew) and `handle` (the link to send). */
export const prefetchBoard = (scope: BoardScope, opts: { uid?: string; handle?: string; size?: ShareSize } = {}) => {
  const r = boardRequest(scope, opts)
  return prefetchImage(r.image, r.filename)
}
export const shareBoard = (scope: BoardScope, opts: { uid?: string; handle?: string; size?: ShareSize } = {}) => sharePicture(boardRequest(scope, opts))
