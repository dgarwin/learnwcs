import { Link } from 'react-router'
import { useDueDrills } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'

/** S16. Drill in progress. WS-TRAIN adds the timer, beat badge and practice track. */
export function DrillPlay() {
  const due = useDueDrills(60)
  const first = due.data?.[0]
  return (
    <Screen name="train-play" title="Drill in progress" back="/train">
      <Status loading={due.isPending} error={due.error} />
      <div className="row" style={{ alignItems: 'baseline', justifyContent: 'space-between' }}>
        <span style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 56, lineHeight: 1 }}>1:00</span>
        <span className="muted">1 of {due.data?.length ?? 1}</span>
      </div>
      {first ? (
        <section className="card stack" data-testid="current-drill">
          <h2>{first.item.title}</h2>
          {first.item.text && <p className="muted">{first.item.text}</p>}
        </section>
      ) : (
        due.data && <p className="muted">Nothing due right now. Pick a circuit instead.</p>
      )}
      <Link to="/train" className="btn btn-block">Stop</Link>
    </Screen>
  )
}
