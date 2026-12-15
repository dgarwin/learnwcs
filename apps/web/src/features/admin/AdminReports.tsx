// WS-LAUNCH: /admin/reports, the moderators' review list. Only callers with
// the custom claim admin: true get the list (the api and the rules both
// check); everyone else sees a short note. Each report can be dismissed, and
// items and circuits can be hidden.
import { Link } from 'react-router'
import { DataError } from '../../data/client.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useAdminReports, useResolveReport } from '../block/hooks.ts'
import '../block/block.css'

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function AdminReports() {
  const list = useAdminReports()
  const resolve = useResolveReport()
  const forbidden = list.error instanceof DataError && (list.error.code === 'forbidden' || list.error.code === 'unauthenticated')
  const reports = list.data ?? []

  return (
    <Screen name="admin-reports" title="Reports" back="/settings">
      {forbidden ? (
        <div className="card stack" data-testid="admin-only">
          <p>This page is for the moderators.</p>
          <Link to="/" className="btn btn-block">Back home</Link>
        </div>
      ) : (
        <Status loading={list.isPending} error={list.error} />
      )}
      {list.data && reports.length === 0 && <p className="card" data-testid="admin-empty">No open reports. All calm.</p>}
      {reports.length > 0 && <p className="muted">{reports.length} open, newest first.</p>}
      <ul className="stack" data-testid="admin-list">
        {reports.map((r) => {
          const busy = resolve.isPending && resolve.variables?.id === r.id
          return (
            <li key={r.id} className="card lx-report stack" data-testid={`report-${r.id}`}>
              <dl>
                <dt>What</dt>
                <dd>{r.target ? r.target.label : `${r.targetKind} ${r.targetId} (already gone)`}</dd>
                {r.target?.owner && (<><dt>By</dt><dd>{r.target.owner}</dd></>)}
                {r.target?.url && (<><dt>Link</dt><dd>{r.target.url}</dd></>)}
                {r.target?.text && (<><dt>Text</dt><dd>{r.target.text}</dd></>)}
                <dt>Reason</dt>
                <dd>{r.reason}</dd>
                <dt>From</dt>
                <dd>{r.from.handle ? `@${r.from.handle}` : r.from.uid}</dd>
                <dt>When</dt>
                <dd>{when(r.createdAt)}</dd>
              </dl>
              <div className="lx-actions">
                <button type="button" className="btn" disabled={busy} onClick={() => resolve.mutate({ id: r.id, action: 'dismiss' })}
                  aria-label={`Dismiss: ${r.target?.label ?? r.targetId}`}>
                  Dismiss
                </button>
                {r.canHide && (
                  <button type="button" className="btn lx-danger" disabled={busy} onClick={() => resolve.mutate({ id: r.id, action: 'hide' })}
                    aria-label={`Hide it: ${r.target?.label ?? r.targetId}`}>
                    Hide it
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {resolve.isError && <p role="alert" className="muted">That didn’t go through. Please try again.</p>}
    </Screen>
  )
}
