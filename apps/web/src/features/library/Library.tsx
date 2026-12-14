import { Link } from 'react-router'
import { useLibrary } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'

/** S19. Library: everything you've unlocked. WS-TRAIN adds filters, tags and search. */
export function Library() {
  const library = useLibrary()
  return (
    <Screen name="library" title="Library" action={<Link to="/library/add" className="btn btn-primary" style={{ minHeight: 44, fontSize: 16 }}>Add</Link>}>
      <Status loading={library.isPending} error={library.error} />
      <ul className="list" data-testid="library-list">
        {library.data?.map((l) => (
          <li key={l.id} className="list-row">
            <span className="stack grow" style={{ gap: 0 }}>
              <b>{l.item?.title ?? l.circuit?.name ?? l.id}</b>
              <span className="muted" style={{ fontSize: 14 }}>{l.item ? l.item.type : 'circuit'}{l.tags.length ? ` · ${l.tags.join(', ')}` : ''}</span>
            </span>
          </li>
        ))}
      </ul>
      <Link to="/circuits/new" className="btn btn-block">Build a circuit</Link>
    </Screen>
  )
}
