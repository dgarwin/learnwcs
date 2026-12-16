import { useSearchParams } from 'react-router'
import { useLeaderboard, useMe, useMyStats } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Podium, RanksTabs } from './parts.tsx'
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH
import { plural, sceneLabel, scopeOf, splitBoard, tabOf } from './progress.ts'
import './ranks.css'
import { RanksMe } from './RanksMe.tsx'
import { ShareAction } from '../../ui/ShareAction.tsx'

/**
 * S22 Leaderboards (Leaderboards.dc.html): Friends, your home scene, Global,
 * and Me. Training days in the last 4 weeks, then minutes, then name. Cozy:
 * nobody is called last, friends with nothing logged yet are "warming up"
 * without a number, and if you're not on a big board you get your own line.
 */
/** /ranks opens on your own progress (Me); ?board= picks a board. */
export function RanksIndex() {
  const [params] = useSearchParams()
  return params.get('board') ? <Ranks /> : <RanksMe />
}

export function Ranks() {
  const [params] = useSearchParams()
  const tab = tabOf(params.get('board'))
  const me = useMe()
  const scene = me.data?.homeScene
  const board = useLeaderboard(scopeOf(tab, scene))
  const mine = useMyStats()
  const meId = me.data?.id
  const blocked = useBlocked() // WS-LAUNCH: blocked people are left off every board
  const split = board.data ? splitBoard(blocked.visible(board.data.rows, (r) => r.uid)) : null
  const onBoard = !!split && [...split.ranked, ...split.warming].some((r) => r.uid === meId)
  const share = `/share/board${tab === 'friends' ? '' : `?board=${tab}`}`

  return (
    <Screen name="ranks" title="Ranks" back="/train" action={<ShareAction to={share} label="Share my board" />}>
      <RanksTabs active={tab} scene={scene} />
      <p className="muted rk-note">Training days in the last 4 weeks. Up to 20 minutes counts each day.</p>
      <Status loading={board.isPending} error={board.error} />
      {split && (
        <section aria-label={`${tab === 'friends' ? 'Friends' : tab === 'scene' ? sceneLabel(scene) : 'Global'} board`} className="stack rk-board" data-testid="board" data-scope={board.data?.scope}>
          {split.ranked.length === 0 ? (
            <p className="card rk-empty">The board fills up as people train. One minute counts!</p>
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
                    <span className="rk-days">{plural(r.days28, 'day')}<span className="sr-only">, {plural(r.minutes28, 'minute')}</span></span>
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
                  ? `${plural(mine.data.stats.days28, 'day')}, ${plural(mine.data.stats.minutes28, 'min', 'min')}`
                  : 'A minute of practice puts you here'}
              </span>
            </div>
          )}
        </section>
      )}
    </Screen>
  )
}
