// /settings/bug: tell us what went wrong. What the app attaches (the build,
// the last screens, errors this visit, the phone and screen size) is shown in
// full before sending; it goes to the moderators' list at /admin/bugs.
import { useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useMe, useReportBug } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { bugContext } from './context.ts'
import '../block/block.css'

const MAX = 2000

export function ReportBug() {
  const me = useMe()
  const send = useReportBug()
  const [text, setText] = useState('')
  // Taken once, when the screen opens: the screens before this one.
  const [context] = useState(bugContext)
  const id = useId()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim() || send.isPending) return
    send.mutate({ text: text.trim(), context })
  }

  if (send.isSuccess) {
    return (
      <Screen name="settings-bug" title="Report a bug" back="/settings">
        <div className="card stack" role="status" data-testid="bug-thanks">
          <b>Thanks, that’s sent.</b>
          <span className="muted">We read every one. A fix shows up as an update to the app.</span>
        </div>
        <Link to="/" className="btn btn-primary btn-block">Back to training</Link>
      </Screen>
    )
  }

  return (
    <Screen name="settings-bug" title="Report a bug" back="/settings">
      <Status loading={me.isPending} error={me.error} />
      {me.data === null && <p className="card">Sign in first, so we can tell your report from spam.</p>}
      {me.data && (
        <form className="stack" onSubmit={submit} data-testid="bug-form">
          <label htmlFor={`${id}-text`}><b>What happened?</b></label>
          <small className="muted" id={`${id}-hint`}>What you tapped, what you expected, and what you saw instead.</small>
          <textarea
            id={`${id}-text`}
            className="textarea"
            rows={6}
            maxLength={MAX}
            value={text}
            aria-describedby={`${id}-hint`}
            onChange={(e) => setText(e.target.value)}
            data-testid="bug-text"
          />
          <details className="card" data-testid="bug-context">
            <summary>What we send with it</summary>
            <div className="lx-report">
            <dl>
              <dt>App version</dt>
              <dd>{context.version}</dd>
              <dt>Last screens</dt>
              <dd>{context.screens.length ? context.screens.join(' › ') : 'None yet'}</dd>
              <dt>Errors</dt>
              <dd>{context.errors.length ? context.errors.join('; ') : 'None this visit'}</dd>
              <dt>Phone</dt>
              <dd style={{ overflowWrap: 'anywhere' }}>{context.device || 'Unknown'}</dd>
              <dt>Screen</dt>
              <dd>{context.viewport}</dd>
            </dl>
            </div>
            <small className="muted">Plus who sent it, so we can follow up. Never your location.</small>
          </details>
          {send.isError && <p className="muted" role="alert">That didn’t send. Check your connection and try again.</p>}
          <button type="submit" className="btn btn-primary btn-block" disabled={!text.trim() || send.isPending} data-testid="bug-send">
            {send.isPending ? 'Sending…' : 'Send'}
          </button>
        </form>
      )}
    </Screen>
  )
}
