import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { useMe, useMyStats } from '../../data/hooks.ts'
import { ME_FILENAME, boardImageUrl, meRequest, prefetchImage } from '../../share/index.ts'
import { Screen } from '../../ui/Screen.tsx'
import { useShareBoardKey } from '../block/hooks.ts' // WS-LAUNCH
import { useToday } from './useToday.ts'
import { BOARD_TABS, BOARD_TITLE, ME_HEADLINE, monthStats, scopeOf, tabOf, type BoardTab } from './progress.ts'
import { boardShare, prepareBoard, type BoardShareTarget } from './share.ts'
import { ShareButtons } from '../../ui/ShareButtons.tsx'
import { SharePicture } from '../../ui/SharePicture.tsx'
import './ranks.css'

/**
 * S24 Share your board (ShareBoard.dc.html). The picture is the og service's
 * story-size board (WS-OG), fetched as the screen opens. Share opens the
 * phone's share sheet with the picture and link (Save Image is in the sheet);
 * where the browser can't share, the link is copied.
 */
export function ShareBoard() {
  const [params, setParams] = useSearchParams()
  const isMe = params.get('board') === 'me'
  const tab = tabOf(params.get('board'))
  const me = useMe()
  const scope = scopeOf(tab)
  // WS-LAUNCH: the friends board picture is addressed by an opaque share id, never the uid.
  const shareKey = useShareBoardKey(!!me.data && (scope === 'friends' || scope === 'local'))
  // WS-LAUNCH: Friends and Local pictures are addressed by your opaque share id, never your uid.
  const boardId = scope === 'friends' || scope === 'local' ? shareKey.data : me.data?.id
  const target: BoardShareTarget | null = me.data && boardId ? { scope, uid: boardId, handle: me.data.handle } : null
  const image = target ? boardImageUrl(scope, { uid: target.uid, size: 'story' }) : null

  const uid = boardId
  const handle = me.data?.handle
  useEffect(() => {
    if (uid) void prepareBoard({ scope, uid, handle })
  }, [scope, uid, handle])

  const pick = (t: BoardTab | 'me') => setParams(t === 'friends' ? {} : { board: t }, { replace: true })
  const tabs = (
    <div className="rk-tabs rk-tabs-4" role="group" aria-label="Which board">
      <button type="button" className="rk-tab" aria-pressed={isMe} onClick={() => pick('me')} data-testid="share-tab-me">Me</button>
      {BOARD_TABS.map((t) => (
        <button key={t} type="button" className="rk-tab" aria-pressed={!isMe && t === tab} onClick={() => pick(t)}>
          {label(t)}
        </button>
      ))}
    </div>
  )
  if (isMe) {
    return (
      <Screen name="share" title="Share your board" back="/ranks">
        {tabs}
        <MeShare />
      </Screen>
    )
  }
  function label(t: BoardTab) {
    return BOARD_TITLE[t]
  }
  return (
    <Screen name="share" title="Share your board" back={`/leaderboards/${tab}`}>
      {tabs}
      <SharePicture image={image} alt={`The ${label(tab)} board as a story picture: training days in the last 4 weeks`} />
      <ShareButtons key={`${scope}:${boardId ?? ''}`} request={target ? boardShare(target) : null} />
    </Screen>
  )
}

/** "Me": your own days and drills this month, drawn by the og service like every other share picture. */
function MeShare() {
  const me = useMe()
  const progress = useMyStats()
  const day = useToday()
  const key = useShareBoardKey(!!me.data)
  const handle = me.data?.handle
  const request = handle && key.data ? meRequest(key.data, handle, day, `${ME_HEADLINE(monthStats(progress.data?.days ?? {}, day).days)} on WCS Trainer. Practice with me!`) : null
  const image = request?.image ?? null
  useEffect(() => {
    if (image) void prefetchImage(image, ME_FILENAME)
  }, [image])
  return (
    <>
      <SharePicture image={image} alt="My practice this month as a story picture" />
      <ShareButtons key={image ?? ''} request={request} />
    </>
  )
}
