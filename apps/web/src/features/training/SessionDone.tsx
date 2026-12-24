import type { DayDoc, SessionKind } from '@8bit/shared'
import { useEffect, useMemo } from 'react'
import { Link } from 'react-router'
import { useMe, useMyStats } from '../../data/hooks.ts'
import { Studio } from '../../pixel/Studio.tsx'
import { SHARE_OUTCOME_TEXT, prefetchStudio, sharePicture, studioRequest } from '../../share/index.ts'
import { ShareAction } from '../../ui/ShareAction.tsx'
import { lastSevenDays } from './plan.ts'
// ---- WS-ANALYTICS: feedback prompt mount ----
import { FeedbackPrompt } from '../feedback/FeedbackPrompt.tsx'
import { feedbackStore } from '../feedback/store.ts'
// ---- end WS-ANALYTICS ----
import './training.css'

export interface FinishedSession {
  kind: SessionKind
  seconds: number
  items: string[]
  startedAt: string
  tz: string
  /** Logged practice: what you worked on. */
  note?: string
  /** The local day it finished on, in `tz`. */
  today: string
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * S18. Session done: it counts, and here is your week in days and minutes.
 * Nothing about streaks, nothing about moves: just that you showed up.
 * The player saves the session (users/{uid}/sessions/{id}) as it shows this;
 * the jobs turn it into the day's credit, and `result` is that same sum, shown
 * straight away.
 */
export function SessionDone({ session, result, failed, onRetry }: {
  session: FinishedSession
  result?: { day: string; credit: DayDoc }
  failed: boolean
  onRetry: () => void
}) {
  const me = useMe()
  const stats = useMyStats()

  const days: Record<string, DayDoc> = { ...(stats.data?.days ?? {}) }
  if (result && (days[result.day]?.rawSeconds ?? 0) < result.credit.rawSeconds) days[result.day] = result.credit
  const week = lastSevenDays(days, session.today)
  const mins = Math.max(1, Math.ceil(session.seconds / 60))
  const ready = !!result && !!stats.data
  const uid = me.data?.id
  const fbStore = useMemo(() => (uid ? feedbackStore(uid) : null), [uid]) // WS-ANALYTICS
  const handle = me.data?.handle
  // Fetch the studio picture now, so the share sheet opens straight from the tap.
  useEffect(() => {
    if (handle) void prefetchStudio(handle)
  }, [handle])
  const practised = session.seconds < 60 ? plural(session.seconds, 'second') : plural(mins, 'minute')
  const share = async () => {
    if (!handle) return ''
    return SHARE_OUTCOME_TEXT[await sharePicture(studioRequest(handle, `I just practiced ${practised} of West Coast Swing on 8 Bit WCS. Come dance with me!`))]
  }

  return (
    <main className="screen session-done" data-testid="screen-session-done">
      <div className="stack" style={{ gap: 6 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="eyebrow">NICE WORK · {session.seconds < 60 ? plural(session.seconds, 'SECOND', 'SECONDS') : plural(mins, 'MINUTE', 'MINUTES')}</span>
          <ShareAction onShare={share} label="Share my practice" disabled={!handle} testid="done-share" />
        </div>
        <h1 className="done-title">That counts. Every minute does.</h1>
      </div>
      <div className="done-studio">
        {/* Your own move, played over and over, as friends see it in your studio. No move yet: the plain dance pose. */}
        {me.data?.move ? (
          <Studio room={me.data.studio.room} look={me.data.sprite} move={me.data.move} aria-label="Your dancer, dancing in your studio" data-testid="done-studio" />
        ) : (
          <Studio room={me.data?.studio.room ?? 'den'} owner={{ look: me.data?.sprite, pose: 'dance' }} aria-label="Your dancer, dancing in your studio" data-testid="done-studio" />
        )}
        {me.data?.catchphrase && <div className="bubble done-bubble">{me.data.catchphrase}</div>}
      </div>
      <p className="muted">Friends who visit your studio see you dancing.</p>

      {failed ? (
        <div className="card stack" role="alert">
          <span>We couldn’t save this one just now.</span>
          <button type="button" className="btn" onClick={onRetry}>Try again</button>
        </div>
      ) : (
        <div className="done-stats" data-testid="done-stats" aria-busy={!ready}>
          <div className="card stat-tile">
            <b data-testid="done-days">{ready ? plural(week.days, 'day') : '…'}</b>
            <span className="muted">trained in the last 7 days</span>
          </div>
          <div className="card stat-tile">
            <b data-testid="done-minutes">{ready ? `${week.minutes} min` : '…'}</b>
            <span className="muted">in the last 7 days</span>
          </div>
        </div>
      )}
      {/* ---- WS-ANALYTICS: one-question feedback, from the 3rd session ---- */}
      {fbStore && <FeedbackPrompt store={fbStore} sessionKey={session.startedAt} saved={!!result} />}

      <div className="grow" />
      <div className="row player-actions">
        <Link to="/train" className="btn btn-primary grow">Done</Link>
      </div>
    </main>
  )
}
