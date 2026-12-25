import { Link } from 'react-router'
import { scoring } from '@8bit/shared'
import { useMyStats, useMySessions } from '../../data/hooks.ts'
import { useDrillCounts, useSessionTitle } from './useSessions.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useToday } from './useToday.ts'
import { calendar, dayLabel, monthStats } from './progress.ts'
import { Icon } from '../../pixel/icons.tsx'
import './ranks.css'
import { SessionFeel } from '../library/AssessParts.tsx'
import { ShareAction } from '../../ui/ShareAction.tsx'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/**
 * S23 My progress (MyProgress.dc.html): training days and drills done. A
 * calendar of the last four weeks, then your latest practice. No minutes, no
 * streaks, nothing that runs out: rest days are just rest.
 */
export function RanksMe() {
  const progress = useMyStats()
  const s = progress.data?.stats
  const day = useToday()
  const drills = useDrillCounts()
  const weeks = progress.data ? calendar(progress.data.days, day, 4, drills) : []
  const thisWeek = weeks.at(-1)
  const month = monthStats(progress.data?.days ?? {}, day, drills)

  return (
    <Screen name="ranks-me" title="History" back="/train" action={<ShareAction to="/share/board?board=me" label="Share my practice" />}>
      <h2 className="sr-only">My progress</h2>
      <Link to="/leaderboards" className="list-row card rk-boards-link" data-testid="open-leaderboards">
        <Icon name="ranks" size={20} />
        <span className="grow stack" style={{ gap: 2 }}>
          <b>Leaderboards</b>
          <small className="muted">Friends, Local and Global</small>
        </span>
        <span aria-hidden="true">›</span>
      </Link>
      <Status loading={progress.isPending} error={progress.error} />
      {s && thisWeek && (
        <>
          <div className="rk-stats" data-testid="my-stats">
            <div className="rk-stat"><b data-testid="stat-days">{month.days}</b><span>days this month</span></div>
            <div className="rk-stat"><b data-testid="stat-drills">{month.drills}</b><span>{month.drills === 1 ? 'drill' : 'drills'} this month</span></div>
            <div className="rk-stat"><b data-testid="stat-week">{thisWeek.drills}</b><span>{thisWeek.drills === 1 ? 'drill' : 'drills'} this week</span></div>
          </div>

          <section className="card stack rk-cal" aria-labelledby="rk-cal-h">
            <h3 id="rk-cal-h" className="rk-h">Last 4 weeks</h3>
            <div className="rk-grid rk-weekdays" aria-hidden="true">
              {WEEKDAYS.map((d, i) => <span key={i}>{d}</span>)}
            </div>
            <ol className="rk-grid" data-testid="calendar">
              {weeks.flatMap((w) => w.days).map((d) => (
                <li key={d.day} className={`rk-day rk-${d.shade}${d.isToday ? ' rk-today' : ''}`} title={dayLabel(d)} data-day={d.day} data-shade={d.shade}>
                  <span className="sr-only">{dayLabel(d)}</span>
                </li>
              ))}
            </ol>
            <div className="rk-legend" aria-hidden="true">
              <span><i className="rk-rest" />rest</span>
              <span><i className="rk-some" />1–2 drills</span>
              <span><i className="rk-more" />3+ drills</span>
            </div>
          </section>
          <p className="muted rk-note">Every day you train stays on your calendar.</p>

          <RecentPractice />
        </>
      )}
    </Screen>
  )
}

const RECENT = 5
const WHEN = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** Your last few sessions, newest first, and the whole log a tap away. */
function RecentPractice() {
  const sessions = useMySessions()
  const titleOf = useSessionTitle()
  const recent = (sessions.data ?? []).slice(0, RECENT)
  return (
    <section className="card stack" aria-labelledby="rk-recent-h" data-testid="recent-practice">
      <h3 id="rk-recent-h" className="rk-h">Recent practice</h3>
      {sessions.data && recent.length === 0 && <p className="muted">Nothing yet. Every day you dance counts.</p>}
      {recent.length > 0 && (
        <ul className="list">
          {recent.map((x) => {
            const n = new Set(x.items).size
            return (
              <li key={x.id} className="list-row" data-testid={`recent-${x.id}`}>
                <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
                  <span className="rk-log-title">{titleOf(x)}</span>
                  <span className="muted">{WHEN.format(new Date(`${scoring.localDay(x.startedAt, x.tz)}T12:00:00Z`))}</span>
                  <SessionFeel s={x} testid={`recent-feel-${x.id}`} />
                </span>
                {n > 0 && <span className="muted">{n} {n === 1 ? 'drill' : 'drills'}</span>}
              </li>
            )
          })}
        </ul>
      )}
      {(sessions.data?.length ?? 0) > 0 && (
        <Link to="/ranks/log" className="btn" data-testid="open-log">See all practice</Link>
      )}
    </section>
  )
}
