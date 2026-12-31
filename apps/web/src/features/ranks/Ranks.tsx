import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { useLeaderboard, useMe, useMyLocation, useMyStats } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Podium } from './parts.tsx'
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH
import { BOARD_TABS, BOARD_TITLE, plural, scopeOf, splitBoard, studioLink, tabOf, type BoardTab } from './progress.ts'
import './ranks.css'
import { RanksMe } from './RanksMe.tsx'
import { ShareAction } from '../../ui/ShareAction.tsx'

/** /ranks is your History; an old ?board= link opens the leaderboards there. */
export function RanksIndex() {
  const [params] = useSearchParams()
  const board = params.get('board')
  if (board && board !== 'me') return <Navigate to={`/leaderboards/${tabOf(board)}`} replace />
  return <RanksMe />
}

/**
 * S22 Leaderboards (Leaderboards.dc.html): Friends, your home scene and
 * Global, one under the other, the top three of each so all three fit; "See
 * all" opens a board in full (/leaderboards/friends|scene|global). Training days in the last 4 weeks, then name.
 * Cozy: nobody is called last, friends with nothing logged yet are "warming
 * up" without a number, and if you're not on a big board you get your own line.
 */
export function Leaderboards() {
  const me = useMe()
  return (
    <Screen name="ranks" title="Leaderboards" back="/ranks" action={<ShareAction to="/share/board" label="Share my board" />}>
      <p className="muted rk-note">Days practiced in the last 4 weeks.</p>
      {BOARD_TABS.map((tab) => <Board key={tab} tab={tab} meId={me.data?.id} />)}
    </Screen>
  )
}

/** One board in full: everyone on it, in order. */
export function LeaderboardFull() {
  const { board = 'friends' } = useParams()
  const tab = tabOf(board)
  const me = useMe()
  const share = `/share/board${tab === 'friends' ? '' : `?board=${tab}`}`
  return (
    <Screen name="ranks-board" title={titleOf(tab)} back="/leaderboards" action={<ShareAction to={share} label="Share my board" />}>
      <p className="muted rk-note">Days practiced in the last 4 weeks.</p>
      <Board tab={tab} meId={me.data?.id} full />
    </Screen>
  )
}

const ordinal = (n: number) => {
  const t = n % 100
  const s = t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${s}`
}

const titleOf = (tab: BoardTab) => BOARD_TITLE[tab]

function Board({ tab, meId, full = false }: { tab: BoardTab; meId: string | undefined; full?: boolean }) {
  const board = useLeaderboard(scopeOf(tab))
  // Local needs your location (Settings › Location); without one the board is a way to set it.
  const loc = useMyLocation()
  const noLocation = tab === 'local' && loc.isSuccess && loc.data === null
  const mine = useMyStats()
  const blocked = useBlocked() // WS-LAUNCH: blocked people are left off every board
  const split = board.data ? splitBoard(blocked.visible(board.data.rows, (r) => r.uid)) : null
  const onBoard = !!split && [...split.ranked, ...split.warming].some((r) => r.uid === meId)
  const title = titleOf(tab)
  const headId = `board-${tab}-h`

  return (
    <section id={`board-${tab}`} aria-labelledby={headId} className={full ? 'stack rk-board' : 'stack rk-board rk-compact'} data-testid={`board-${tab}`} data-scope={board.data?.scope}>
      {full ? <h2 id={headId} className="sr-only">{title}</h2> : <h2 id={headId} className="rk-board-h">{title}</h2>}
      <Status loading={board.isPending} error={board.error} />
      {noLocation && (
        <Link to="/settings/location" className="card rk-empty rk-set-location" data-testid="board-local-set">
          <b>Set your location</b>
          <span className="muted">See dancers within 100 miles of you. Off until you set it.</span>
        </Link>
      )}
      {split && !noLocation && (
        <>
          {split.ranked.length === 0 ? (
            <p className="card rk-empty">{tab === 'local' ? 'Nobody within 100 miles has practiced yet. Your board updates every hour.' : 'The board fills up as people practice. Every day counts!'}</p>
          ) : (
            <Podium rows={split.ranked} meId={meId} linked {...(full ? {} : { size: 30, scale: 0.8 })} />
          )}
          {full && split.ranked.length > 3 && (
            <ol className="rk-list" data-testid="board-rest">
              {split.ranked.slice(3).map((r) => {
                const isMe = r.uid === meId
                return (
                  <li key={r.uid} data-uid={r.uid}>
                    <Link {...studioLink(r)} className={isMe ? 'rk-row rk-row-me' : 'rk-row'} data-testid={`board-row-${r.uid}`}>
                      <b className="rk-place">{r.place}</b>
                      <span className="grow">{isMe ? 'You' : r.displayName}</span>
                      <span className="rk-days">{plural(r.days28, 'day')}</span>
                    </Link>
                  </li>
                )
              })}
            </ol>
          )}
          {full && split.warming.length > 0 && (
            <div className="card rk-warming" data-testid="board-warming">
              <b>Warming up</b>
              <span className="muted">{split.warming.map((r) => (r.uid === meId ? 'You' : r.displayName)).join(', ')}</span>
            </div>
          )}
          {!full && <MoreLink tab={tab} split={split} meId={meId} days={mine.data?.stats.days28} />}
          {full && !onBoard && mine.data && tab !== 'friends' && (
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

/** Under each board's top three: where you are, and the way to the whole board. */
function MoreLink({ tab, split, meId, days }: { tab: BoardTab; split: ReturnType<typeof splitBoard>; meId: string | undefined; days: number | undefined }) {
  const mine = split.ranked.find((r) => r.uid === meId)
  const you = mine
    ? mine.place <= 3 ? null : `You’re ${ordinal(mine.place)} · ${plural(mine.days28, 'day')}`
    : split.warming.some((r) => r.uid === meId) ? 'You’re warming up'
      : days ? `You · ${plural(days, 'day')}` : null
  const count = split.ranked.length + split.warming.length
  return (
    <Link to={`/leaderboards/${tab}`} className="rk-see-all" data-testid={`board-more-${tab}`}>
      <span className="grow muted">{you}</span>
      <b>See all{count > 3 ? ` ${count}` : ''} ›</b>
    </Link>
  )
}
