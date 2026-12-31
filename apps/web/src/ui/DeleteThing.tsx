// Delete a drill or collection you made, after a second tap to be sure.
import { useState } from 'react'

export function DeleteThing({ what, name, note, onDelete, testid }: {
  what: 'drill' | 'collection' | 'playlist'
  name: string
  /** What else goes with it, said in the confirmation. */
  note?: string
  onDelete: () => Promise<void>
  testid?: string
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!confirm) {
    return (
      <button type="button" className="btn btn-block btn-danger" onClick={() => setConfirm(true)} data-testid={testid}>
        Delete {what}
      </button>
    )
  }
  return (
    <div className="card card-outline stack" role="group" aria-label={`Delete this ${what}`} data-testid={testid && `${testid}-confirm`}>
      <p style={{ margin: 0 }}>Delete “{name}”? This can’t be undone.{note ? ` ${note}` : ''}</p>
      <button
        type="button"
        className="btn btn-block btn-danger"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setFailed(false)
          try {
            await onDelete()
          } catch {
            setFailed(true)
            setBusy(false)
          }
        }}
      >
        {busy ? 'Deleting…' : `Yes, delete it`}
      </button>
      <button type="button" className="btn btn-block" onClick={() => setConfirm(false)} disabled={busy}>Keep it</button>
      {failed && <p role="alert" className="muted" style={{ margin: 0 }}>That didn’t work. Please try again.</p>}
    </div>
  )
}
