// S24: sharing a board. The picture comes from the og service (WS-OG) through
// prefetchBoard, fetched when the screen opens so the share sheet can open
// straight from the tap (Safari needs that). With a file the sheet gets the
// picture; without one, or where files can't be shared, the link is copied.
import type { BoardScope } from '../../data/client.ts'
import { PUBLIC_ORIGIN, prefetchBoard, profileLink } from '../../share/index.ts'

export type BoardShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed'

export interface BoardShareTarget {
  scope: BoardScope
  /** Whose board it is (needed for the friends board). */
  uid?: string
  /** The link that goes with it: your /u/ page. */
  handle?: string
}

export const boardLink = (t: BoardShareTarget) => (t.handle ? profileLink(t.handle) : `${PUBLIC_ORIGIN}/`)

const TITLE = '8 Bit WCS'
const TEXT = 'Our training days on 8 Bit WCS. Join our crew!'

/** Starts fetching the picture. Never rejects. */
export const prepareBoard = (t: BoardShareTarget) => prefetchBoard(t.scope, { uid: t.uid, handle: t.handle })

export interface ShareEnv {
  share?: (data: ShareData) => Promise<void>
  canShare?: (data: ShareData) => boolean
  copy?: (text: string) => Promise<void>
}

function browserEnv(): ShareEnv {
  const nav = typeof navigator === 'undefined' ? undefined : navigator
  return {
    share: nav?.share ? (d) => nav.share(d) : undefined,
    canShare: nav?.canShare ? (d) => nav.canShare(d) : undefined,
    copy: nav?.clipboard?.writeText ? (t) => nav.clipboard.writeText(t) : undefined,
  }
}

const isAbort = (e: unknown) => (e as { name?: string } | null)?.name === 'AbortError'

async function copyLink(url: string, env: ShareEnv): Promise<BoardShareOutcome> {
  if (!env.copy) return 'failed'
  try {
    await env.copy(url)
    return 'copied'
  } catch {
    return 'failed'
  }
}

/** The share sheet with the board picture and the link; else the link is copied. */
export async function shareBoardPicture(t: BoardShareTarget, env: ShareEnv = browserEnv()): Promise<BoardShareOutcome> {
  const url = boardLink(t)
  const file = await prepareBoard(t)
  if (file && env.share && env.canShare?.({ files: [file] })) {
    try {
      await env.share({ files: [file], title: TITLE, text: TEXT, url })
      return 'shared'
    } catch (e) {
      if (isAbort(e)) return 'cancelled'
    }
  }
  return copyLink(url, env)
}

/** The share sheet with just the link (other apps, messages); else the link is copied. */
export async function shareBoardLink(t: BoardShareTarget, env: ShareEnv = browserEnv()): Promise<BoardShareOutcome> {
  const url = boardLink(t)
  if (env.share) {
    try {
      await env.share({ title: TITLE, text: TEXT, url })
      return 'shared'
    } catch (e) {
      if (isAbort(e)) return 'cancelled'
    }
  }
  return copyLink(url, env)
}

export const OUTCOME_TEXT: Record<BoardShareOutcome, string> = {
  shared: 'Shared. Thanks for spreading the dance!',
  copied: 'Link copied. Paste it anywhere.',
  cancelled: '',
  failed: 'Couldn’t share from this browser. Save the image instead.',
}
