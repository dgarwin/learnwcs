import { useLibrary } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'

/** S21. Build a circuit. WS-TRAIN builds reorder, durations and publish. */
export function CircuitNew() {
  const library = useLibrary()
  const items = library.data?.filter((l) => l.item) ?? []
  return (
    <Screen name="circuit-new" title="New circuit" back="/library">
      <label className="field">
        <span className="label">Name</span>
        <input className="input" placeholder="My warm-up" />
      </label>
      <h2>From your library</h2>
      <Status loading={library.isPending} error={library.error} />
      <ul className="list" data-testid="circuit-candidates">
        {items.map((l) => (
          <li key={l.id} className="list-row">
            <span className="grow">{l.item!.title}</span>
            <span className="muted" style={{ fontSize: 14 }}>{l.item!.type}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-primary btn-block" disabled>Save circuit</button>
    </Screen>
  )
}
