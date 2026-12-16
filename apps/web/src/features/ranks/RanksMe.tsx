import { Link } from 'react-router'
import { useMe, useMyStats } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { RanksTabs } from './parts.tsx'
import { useToday } from './useToday.ts'
import { barScale, calendar, dayLabel, monthStats, plural, shortDay } from './progress.ts'
import './ranks.css'
import { ShareAction } from '../../ui/ShareAction.tsx'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/**
 * S23 My progress (MyProgress.dc.html): training days and minutes only. A
 * calendar of the last four weeks and the minutes in each. No streaks, no
 * "moves learned", nothing that runs out: rest days are just rest.
 */
export function RanksMe() {
  const me = useMe()
  const progress = useMyStats()
  const s = progress.data?.stats
  const day = useToday()
  const weeks = progress.data ? calendar(progress.data.days, day) : []
  const thisWeek = weeks.at(-1)
  const month = monthStats(progress.data?.days ?? {}, day)
  const scale = barScale(weeks)

  return (
    <Screen name="ranks-me" title="Ranks" back="/train" action={<ShareAction to="/share/board?board=me" label="Share my practice" />}>
      <RanksTabs active="me" scene={me.data?.homeScene} />
      <h2 className="sr-only">My progress</h2>
      <Status loading={progress.isPending} error={progress.error} />
      {s && thisWeek && (
        <>
          <div className="rk-stats rk-stats-log" data-testid="my-stats">
            <div className="rk-stat"><b data-testid="stat-days">{month.days}</b><span>days this month</span></div>
            <div className="rk-stat"><b data-testid="stat-minutes">{month.minutes}</b><span>min this month</span></div>
            <div className="rk-stat"><b data-testid="stat-week">{thisWeek.minutes}</b><span>min this week</span></div>
            <Link to="/ranks/log" className="rk-stat rk-stat-log" data-testid="open-log" aria-label="Practice log">
              <LogIcon />
              <span>Log</span>
            </Link>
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
              <span><i className="rk-some" />1–5 min</span>
              <span><i className="rk-more" />5+ min</span>
            </div>
          </section>

          <section className="card stack" aria-labelledby="rk-weeks-h">
            <h3 id="rk-weeks-h" className="rk-h">Minutes each week</h3>
            <ol className="rk-weeks" data-testid="weeks">
              {weeks.map((w, i) => (
                <li key={w.start} className="rk-week">
                  <span className="rk-week-min">{w.minutes}</span>
                  <span className="rk-bar"><span style={{ height: `${Math.round(scale(w.minutes) * 100)}%` }} /></span>
                  <span className="rk-week-label">{i === weeks.length - 1 ? 'This week' : shortDay(w.start)}</span>
                  <span className="sr-only">: {plural(w.minutes, 'minute')} over {plural(w.trained, 'training day')}</span>
                </li>
              ))}
            </ol>
          </section>
          <p className="muted rk-note">Every day you train stays on your calendar. Up to 20 minutes counts each day.</p>
        </>
      )}
    </Screen>
  )
}

function LogIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 11 11" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M1 0h9v11H1zM2 1v9h7V1zM3 2h5v1H3zM3 4h5v1H3zM3 6h5v1H3zM3 8h3v1H3z" fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}
