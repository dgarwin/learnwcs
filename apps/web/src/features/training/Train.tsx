import { useState } from 'react'
import { Link } from 'react-router'
import { useDueDrills, useLibrary } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'

const BUDGETS = [1, 5, 10] as const

/** S15. Train: pick today's practice. WS-TRAIN builds the real picker. */
export function Train() {
  const [minutes, setMinutes] = useState<(typeof BUDGETS)[number]>(1)
  const due = useDueDrills(minutes * 60)
  const library = useLibrary()
  const circuits = library.data?.filter((l) => l.circuit) ?? []
  return (
    <Screen name="train" title="Train" action={<Link to="/library" className="btn">Library</Link>}>
      <div className="row" role="group" aria-label="Time" style={{ gap: 8 }}>
        {BUDGETS.map((m) => (
          <button key={m} type="button" className="chip grow" aria-pressed={minutes === m} onClick={() => setMinutes(m)}>
            {m} min
          </button>
        ))}
      </div>
      <section className="card stack">
        <h2>Smart drills</h2>
        <Status loading={due.isPending} error={due.error} />
        <ul className="stack" data-testid="due-drills" style={{ gap: 4 }}>
          {due.data?.map((d) => <li key={d.item.id}>{d.item.title}</li>)}
        </ul>
        <Link to="/train/play" className="btn btn-primary btn-block">Start</Link>
      </section>
      <h2>Your circuits</h2>
      <ul className="list">
        {circuits.map((l) => (
          <li key={l.id} className="list-row">
            <span className="grow">{l.circuit!.name}</span>
            <span className="muted" style={{ fontSize: 14 }}>{Math.round(l.circuit!.totalSec / 60)} min</span>
          </li>
        ))}
        {library.data && circuits.length === 0 && <li className="list-row muted">No circuits yet.</li>}
      </ul>
      <div className="row" style={{ gap: 8 }}>
        <Link to="/circuits/new" className="btn grow">New circuit</Link>
        <Link to="/settings/reminders" className="btn grow">Reminders</Link>
      </div>
    </Screen>
  )
}
