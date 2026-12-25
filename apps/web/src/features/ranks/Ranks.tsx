import { Navigate, useSearchParams } from 'react-router'
import { useLeaderboard, useMe, useMyStats } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Podium } from './parts.tsx'
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH
import { BOARD_TABS, plural, sceneLabel, scopeOf, splitBoard, type BoardTab } from './progress.ts'
import './ranks.css'
import { RanksMe } from './RanksMe.tsx'
import { ShareAction } from '../../ui/ShareAction.tsx'

/** /ranks is your History; an old ?board= link opens the leaderboards there. */
export function RanksIndex() {
  const [params] = useSearchParams()
  const board = params.get('board')
  if (board && board !== 'me') return <Navigate to={`/leaderboards#board-${board}`} replace />
  return <RanksMe />
}

/**
 * S22 Leaderboards (Leaderboards.dc.html): Friends, your home scene and
 * Global, one under the other. Training days in the last 4 weeks, then name.
 * Cozy: nobody is called last, friends with nothing logged yet are "warming
 * up" without a number, and if you're not on a big board you get your own line.
 */
export function Leaderboards() {
  const me = useMe()
  return (
    <Screen name="ranks" title="Leaderboards" back="/ranks" action={<ShareAction to="/share/board" label="Share my board" />}>
      <p className="muted rk-note">Days practiced in the last 4 weeks.</p>
      {BOARD_TABS.map((tab) => <Board key={tab} tab={tab} scene={me.data?.homeScene} meId={me.data?.id} />)}
    </Screen>
  )
}

const titleOf = (tab: BoardTab, scene: string | undefined) => (tab === 'friends' ? 'Friends' : tab === 'scene' ? sceneLabel(scene) : 'Global')

function Board({ tab, scene, meId }: { tab: BoardTab; scene: string | undefined; meId: string | undefined }) {
  const board = useLeaderboard(scopeOf(tab, scene))
  const mine = useMyStats()
  const blocked = useBlocked() // WS-LAUNCH: blocked people are left off every board
  const split = board.data ? splitBoard(blocked.visible(board.data.rows, (r) => r.uid)) : null
  const onBoard = !!split && [...split.ranked, ...split.warming].some((r) => r.uid === meId)
  const title = titleOf(tab, scene)
  const headId = `board-${tab}-h`

  return (
    <section id={`board-${tab}`} aria-labelledby={headId} className="stack rk-board" data-testid={`board-${tab}`} data-scope={board.data?.scope}>
      <h2 id={headId} className="rk-board-h">{title}</h2>
      <Status loading={board.isPending} error={board.error} />
      {split && (
        <>
          {split.ranked.length === 0 ? (
            <p className="card rk-empty">The board fills up as people train. Every day counts!</p>
          ) : (
            <Podium rows={split.ranked} meId={meId} />
          )}
          {split.ranked.length > 3 && (
            <ol className="rk-list" data-testid="board-rest">
              {split.ranked.slice(3).map((r) => {
                const isMe = r.uid === meId
                return (
                  <li key={r.uid} className={isMe ? 'rk-row rk-row-me' : 'rk-row'} data-uid={r.uid}>
                    <b className="rk-place">{r.place}</b>
                    <span className="grow">{isMe ? 'You' : r.displayName}</span>
                    <span className="rk-days">{plural(r.days28, 'day')}</span>
                  </li>
                )
              })}
            </ol>
          )}
          {split.warming.length > 0 && (
            <div className="card rk-warming" data-testid="board-warming">
              <b>Warming up</b>
              <span className="muted">{split.warming.map((r) => (r.uid === meId ? 'You' : r.displayName)).join(', ')}</span>
            </div>
          )}
          {!onBoard && mine.data && tab !== 'friends' && (
            <div className="rk-row rk-row-me rk-you" data-testid="board-you">
              <span className="grow">You</span>
              <span className="rk-days">
                {mine.data.stats.days28 > 0
                  ? plural(mine.data.stats.days28, 'day')
                  : 'A day of practice puts you here'}
              </span>
            </div>
          )}
        </>
      )}
    </section>
  )
}
