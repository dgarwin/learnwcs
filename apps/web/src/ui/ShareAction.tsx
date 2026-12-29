import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../pixel/icons.tsx'

/**
 * The one Share button: top right of a screen's header, same look
 * everywhere. Either a link to a share screen (`to`), or a button that
 * shares straight away (`onShare`, which returns a line to show, or '').
 * `label` is its accessible name ("Share my card"); it reads "Share", or is
 * just the icon on a phone, where the header also holds the W and Back.
 */
export function ShareAction({ to, onShare, label = 'Share', disabled, testid = 'share-action' }: {
  to?: string
  onShare?: () => Promise<string>
  label?: string
  disabled?: boolean
  testid?: string
}) {
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const body = (
    <>
      <Icon name="share" size={16} />
      <span className="share-word">Share</span>
    </>
  )
  return (
    <span className="share-action-wrap">
      {to ? (
        <Link to={to} className="btn btn-primary share-action" aria-label={label} data-testid={testid}>{body}</Link>
      ) : (
        <button
          type="button"
          className="btn btn-primary share-action"
          aria-label={label}
          data-testid={testid}
          disabled={disabled || busy}
          onClick={async () => {
            if (!onShare) return
            setBusy(true)
            setMsg('')
            try {
              setMsg(await onShare())
            } finally {
              setBusy(false)
            }
          }}
        >
          {body}
        </button>
      )}
      {/* Only there with something to say, so screens with their own status line (the dance card) keep one. */}
      {msg && <span className="share-action-status" role="status" aria-live="polite" data-testid="share-status">{msg}</span>}
    </span>
  )
}
