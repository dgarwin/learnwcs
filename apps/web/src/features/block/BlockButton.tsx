// WS-LAUNCH: "Block" for a person's studio and for Find others. A small sheet
// says what blocking does before it happens. Nothing here tells the other
// person; they simply stop seeing you, and you them.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useBlock } from './hooks.ts'
import './block.css'

export function BlockButton({ uid, name, compact }: { uid: string; name: string; compact?: boolean }) {
  const [asking, setAsking] = useState(false)
  const block = useBlock()
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (asking) first.current?.focus()
  }, [asking])

  if (block.isSuccess && !compact) {
    return (
      <p className="notice" role="status" data-tone="ok" data-testid="blocked-note">
        You blocked {name}. You can unblock them in <Link to="/settings/blocked">Settings</Link>.
      </p>
    )
  }
  return (
    <>
      <button
        type="button"
        className={compact ? 'btn-small' : 'btn btn-block'}
        aria-label={`Block ${name}`}
        disabled={block.isPending || block.isSuccess}
        onClick={() => setAsking(true)}
        data-testid={`block-${uid}`}
      >
        {block.isSuccess ? 'Blocked' : 'Block'}
      </button>
      {asking && (
        <div className="lx-sheet-backdrop" onClick={() => setAsking(false)}>
          <div
            className="lx-sheet"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="block-title"
            aria-describedby="block-text"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === 'Escape' && setAsking(false)}
          >
            <h2 id="block-title">Block {name}?</h2>
            <p id="block-text">
              You won’t see each other’s studios, dancers or posts, and neither of you can add or poke the other.
              They aren’t told. You can unblock any time in Settings.
            </p>
            {block.isError && <p role="alert">That didn’t work. Please try again.</p>}
            <div className="lx-actions">
              <button type="button" className="btn" ref={first} onClick={() => setAsking(false)}>Cancel</button>
              <button
                type="button"
                className="btn lx-danger"
                disabled={block.isPending}
                onClick={() => block.mutate(uid, { onSuccess: () => setAsking(false) })}
                data-testid="block-confirm"
              >
                Block
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
