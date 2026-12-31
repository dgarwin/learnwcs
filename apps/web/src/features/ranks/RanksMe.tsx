import { Link } from 'react-router'
import { scoring } from '@8bit/shared'
import { useMyStats, useMySessions } from '../../data/hooks.ts'
import { useDrillCounts } from './useSessions.ts'
import { LogEntry } from './LogEntry.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useToday } from './useToday.ts'
import { calendar, monthStats } from './progress.ts'
import { TrainedChart } from './TrainedChart.tsx'
import { Icon } from '../../pixel/icons.tsx'
import './ranks.css'

/**
 * S23 My progress (MyProgress.dc.html): training days and drills done, what
 * you trained in the last four weeks by special tag and how it felt, then
 * your latest practice. No minutes, no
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
    <Screen name="ranks-me" title="History">
      <h2 className="sr-only">My progress</h2>
      <Status loading={progress.isPending} error={progress.error} />
      {s && thisWeek && (
        <>
          <TrainedChart today={day} />
          <div className="rk-stats" data-testid="my-stats">
            <div className="rk-stat"><b data-testid="stat-days">{month.days}</b><span>days this month</span></div>
            <div className="rk-stat"><b data-testid="stat-drills">{month.drills}</b><span>{month.drills === 1 ? 'drill' : 'drills'} this month</span></div>
            <div className="rk-stat"><b data-testid="stat-week">{thisWeek.drills}</b><span>{thisWeek.drills === 1 ? 'drill' : 'drills'} this week</span></div>
          </div>
          <Link to="/leaderboards" className="list-row card rk-boards-link" data-testid="open-leaderboards">
            <Icon name="ranks" size={20} />
            <span className="grow stack" style={{ gap: 2 }}>
              <b>Leaderboards</b>
              <small className="muted">Friends, Local and Global</small>
            </span>
            <span aria-hidden="true">›</span>
          </Link>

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
  const recent = (sessions.data ?? []).slice(0, RECENT)
  return (
    <section className="card stack" aria-labelledby="rk-recent-h" data-testid="recent-practice">
      <h3 id="rk-recent-h" className="rk-h">Practice breakdown</h3>
      {sessions.data && recent.length === 0 && <p className="muted">Nothing yet. Every day you dance counts.</p>}
      {recent.length > 0 && (
        <ul className="list">
          {recent.map((x) => (
            <LogEntry key={x.id} s={x} when={WHEN.format(new Date(`${scoring.localDay(x.startedAt, x.tz)}T12:00:00Z`))} testid={`recent-${x.id}`} />
          ))}
        </ul>
      )}
      {(sessions.data?.length ?? 0) > 0 && (
        <Link to="/ranks/log" className="btn" data-testid="open-log">See all practice</Link>
      )}
    </section>
  )
}
