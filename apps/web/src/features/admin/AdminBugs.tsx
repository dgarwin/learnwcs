// /admin/bugs: bug reports from the app, newest first. Close one once it's
// dealt with (it's deleted). Only moderators get the list.
import { Link } from 'react-router'
import { Screen, Status } from '../../ui/Screen.tsx'
import { isForbidden, useAdminBugs, useCloseBug } from './hooks.ts'
import '../block/block.css'

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function AdminBugs() {
  const list = useAdminBugs()
  const close = useCloseBug()
  const bugs = list.data ?? []
  return (
    <Screen name="admin-bugs" title="Bugs" back="/admin">
      {isForbidden(list.error) ? (
        <div className="card stack" data-testid="admin-only">
          <p>This page is for the moderators.</p>
          <Link to="/" className="btn btn-block">Back home</Link>
        </div>
      ) : (
        <Status loading={list.isPending} error={list.error} />
      )}
      {list.data && bugs.length === 0 && <p className="card" data-testid="admin-empty">No open bug reports.</p>}
      {bugs.length > 0 && <p className="muted">{bugs.length} open, newest first.</p>}
      <ul className="stack" data-testid="admin-bugs">
        {bugs.map((b) => (
          <li key={b.id} className="card lx-report stack" data-testid={`bug-${b.id}`}>
            <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{b.text}</p>
            <dl>
              <dt>From</dt>
              <dd>{b.handle ? `@${b.handle}` : b.from}</dd>
              <dt>When</dt>
              <dd>{when(b.createdAt)}</dd>
              <dt>Version</dt>
              <dd>{b.context.version}</dd>
              <dt>Screens</dt>
              <dd>{b.context.screens.join(' › ') || '–'}</dd>
              {b.context.errors.length > 0 && (<><dt>Errors</dt><dd>{b.context.errors.join('; ')}</dd></>)}
              <dt>Phone</dt>
              <dd style={{ overflowWrap: 'anywhere' }}>{b.context.device} · {b.context.viewport}</dd>
            </dl>
            <div className="lx-actions">
              <button type="button" className="btn" disabled={close.isPending && close.variables === b.id} onClick={() => close.mutate(b.id)}
                aria-label={`Close: ${b.text.slice(0, 40)}`}>
                Close
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Screen>
  )
}
