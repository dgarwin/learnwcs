import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { BoardRow } from '@8bit/shared'
import { useLeaderboard, useMe } from '../../data/hooks.ts'
import { boardImageUrl } from '../../share/index.ts'
import { Screen } from '../../ui/Screen.tsx'
import { Podium } from './parts.tsx'
import { useShareBoardKey } from '../block/hooks.ts' // WS-LAUNCH
import { useToday } from './useToday.ts'
import { BOARD_TABS, monthName, plural, sceneLabel, scopeOf, splitBoard, tabOf, type BoardTab } from './progress.ts'
import { OUTCOME_TEXT, boardLink, prepareBoard, shareBoardLink, shareBoardPicture, type BoardShareOutcome, type BoardShareTarget } from './share.ts'
import './ranks.css'

/**
 * S24 Share your board (ShareBoard.dc.html). The picture is the og service's
 * story-size board (WS-OG), fetched as the screen opens. "Story" opens the
 * share sheet with the picture, "Save image" downloads it and "More…" shares
 * the link; where the browser can't share, the link is copied.
 */
export function ShareBoard() {
  const [params, setParams] = useSearchParams()
  const tab = tabOf(params.get('board'))
  const me = useMe()
  const scene = me.data?.homeScene
  const scope = scopeOf(tab, scene)
  // WS-LAUNCH: the friends board picture is addressed by an opaque share id, never the uid.
  const shareKey = useShareBoardKey(!!me.data && scope === 'friends')
  const boardId = scope === 'friends' ? shareKey.data : me.data?.id
  const target: BoardShareTarget | null = me.data && boardId ? { scope, uid: boardId, handle: me.data.handle } : null
  const image = target ? boardImageUrl(scope, { uid: target.uid, size: 'story' }) : null
  const [broken, setBroken] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<BoardShareOutcome | null>(null)

  const uid = boardId
  const handle = me.data?.handle
  useEffect(() => {
    if (uid) void prepareBoard({ scope, uid, handle })
  }, [scope, uid, handle])

  const label = (t: BoardTab) => (t === 'friends' ? 'Friends' : t === 'scene' ? sceneLabel(scene) : 'Global')
  const run = async (fn: typeof shareBoardPicture) => {
    if (!target) return
    setOutcome(null)
    setOutcome(await fn(target))
  }

  return (
    <Screen name="share" title="Share your board" back={tab === 'friends' ? '/ranks' : `/ranks?board=${tab}`}>
      <div className="rk-tabs rk-tabs-3" role="group" aria-label="Which board">
        {BOARD_TABS.map((t) => (
          <button key={t} type="button" className="rk-tab" aria-pressed={t === tab} onClick={() => setParams(t === 'friends' ? {} : { board: t }, { replace: true })}>
            {label(t)}
          </button>
        ))}
      </div>
      <figure className="rk-card-frame" data-testid="share-preview">
        {image && broken !== image ? (
          <img
            src={image}
            width={280}
            height={498}
            className="rk-card-img"
            alt={`The ${label(tab)} board as a story picture: training days in the last 4 weeks`}
            onError={() => setBroken(image)}
            data-testid="share-image"
          />
        ) : (
          <BoardCard tab={tab} scene={scene} meId={me.data?.id} link={target ? boardLink(target) : ''} />
        )}
      </figure>
      <p className="rk-outcome" role="status" data-testid="share-outcome">{outcome ? OUTCOME_TEXT[outcome] : ''}</p>
      <div className="rk-actions">
        <button type="button" className="btn btn-primary" disabled={!target} onClick={() => run(shareBoardPicture)} data-testid="share-story">Story</button>
        {image ? (
          <a className="btn" href={image} download={`8bitwcs-board-${tab}.png`} data-testid="share-save">Save image</a>
        ) : (
          <button type="button" className="btn" disabled>Save image</button>
        )}
        <button type="button" className="btn" disabled={!target} onClick={() => run(shareBoardLink)} data-testid="share-more">More…</button>
      </div>
    </Screen>
  )
}

/** The board drawn in the page, used when the picture can't load (offline, or no og service in dev). */
function BoardCard({ tab, scene, meId, link }: { tab: BoardTab; scene?: string; meId?: string; link: string }) {
  const board = useLeaderboard(scopeOf(tab, scene))
  const day = useToday()
  const ranked: BoardRow[] = board.data ? splitBoard(board.data.rows).ranked : []
  const total = ranked.reduce((n, r) => n + r.days28, 0)
  const who = tab === 'friends' ? 'Our crew' : tab === 'scene' ? `The ${sceneLabel(scene)} scene` : '8 Bit WCS dancers'
  return (
    <div className="rk-card" data-testid="share-card">
      <span className="rk-card-kicker">8 BIT WCS · {monthName(day)}</span>
      <span className="rk-card-head">{who} trained {plural(total, 'day')} in the last 4 weeks</span>
      <Podium rows={ranked} meId={meId} size={38} />
      <ol className="rk-card-rest">
        {ranked.slice(3, 6).map((r, i) => <li key={r.uid}>{i + 4} · {r.displayName} · {plural(r.days28, 'day')}</li>)}
      </ol>
      <span className="grow" />
      <span className="rk-card-join">{tab === 'friends' ? 'Join our crew' : 'Come dance with us'}<br /><b>{link.replace(/^https?:\/\//, '')}</b></span>
    </div>
  )
}
