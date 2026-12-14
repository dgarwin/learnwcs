import { Link } from 'react-router'
import { useMyStats } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'

/** S23. My progress: training days and minutes only. WS-RANKS builds the calendar and weekly bars. */
export function RanksMe() {
  const progress = useMyStats()
  const s = progress.data?.stats
  return (
    <Screen name="ranks-me" title="Ranks" back="/ranks">
      <h2>My progress</h2>
      <Status loading={progress.isPending} error={progress.error} />
      {s && (
        <div className="card row" style={{ justifyContent: 'space-around' }} data-testid="my-stats">
          <div className="stat"><b>{s.days28}</b><span className="muted">training days</span></div>
          <div className="stat"><b>{s.minutes28}</b><span className="muted">minutes</span></div>
        </div>
      )}
      <p className="muted" style={{ fontSize: 14 }}>In the last 4 weeks. Nothing resets; training just adds.</p>
      <Link to="/share/board" className="btn btn-block">Share my progress</Link>
    </Screen>
  )
}
