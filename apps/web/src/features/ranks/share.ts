// S24: which board to share. The picture comes from the og service (WS-OG)
// through prefetchBoard, fetched when the screen opens so the share sheet can
// open straight from the tap (Safari needs that). Sharing and saving go
// through <ShareButtons> with boardRequest, like every other share screen.
import type { BoardScope } from '../../data/client.ts'
import { PUBLIC_ORIGIN, boardRequest, prefetchBoard, profileLink } from '../../share/index.ts'

export interface BoardShareTarget {
  scope: BoardScope
  /** Whose board it is (the share id, for the friends board). */
  uid?: string
  /** The link that goes with it: your /u/ page. */
  handle?: string
}

export const boardLink = (t: BoardShareTarget) => (t.handle ? profileLink(t.handle) : `${PUBLIC_ORIGIN}/`)

/** Starts fetching the picture. Never rejects. */
export const prepareBoard = (t: BoardShareTarget) => prefetchBoard(t.scope, { uid: t.uid, handle: t.handle })

/** What Share and Save image send for a board. */
export const boardShare = (t: BoardShareTarget) => boardRequest(t.scope, { uid: t.uid, handle: t.handle })
