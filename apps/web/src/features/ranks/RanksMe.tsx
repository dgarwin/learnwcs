import { Link } from 'react-router'
import { scoring } from '@8bit/shared'
import { useMyStats, useMySessions } from '../../data/hooks.ts'
import { LogEntry } from './LogEntry.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useToday } from './useToday.ts'
import { TrainedChart } from './TrainedChart.tsx'
import { Icon } from '../../pixel/icons.tsx'
import './ranks.css'

/**
 * S23 My progress (MyProgress.dc.html): what you practiced in the last four
 * weeks by special tag and how it felt, the leaderboards, then your latest
 * practice. No minutes, no streaks, nothing that runs out: rest days are just rest.
 */
export function RanksMe() {
  const progress = useMyStats()
  const s = progress.data?.stats
  const day = useToday()

  return (
    <Screen name="ranks-me" title="History">
      <h2 className="sr-only">My progress</h2>
      <Status loading={progress.isPending} error={progress.error} />
      {s && (
        <>
          <TrainedChart today={day} />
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
