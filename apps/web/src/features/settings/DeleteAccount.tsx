// WS-LAUNCH: /settings/delete. Deleting your account removes your dancer,
// studio, library, training days, friendships and everything else, for good.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useMe } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useDeleteAccount } from '../block/hooks.ts'
import '../block/block.css'

export function DeleteAccount() {
  const me = useMe()
  const del = useDeleteAccount()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)

  if (del.isSuccess) {
    return (
      <Screen name="delete-account" title="Account deleted">
        <p role="status" data-testid="deleted">Your dancer and everything in it are gone. Thanks for dancing with us.</p>
        <Link to="/" className="btn btn-primary btn-block">Back to the start</Link>
      </Screen>
    )
  }
  return (
    <Screen name="delete-account" title="Delete my account" back="/settings">
      <Status loading={me.isPending} error={me.error} />
      {me.data === null && <p className="muted">There’s no account here to delete.</p>}
      {me.data && (
        <>
          <p>This removes, for good:</p>
          <ul className="lx-prose stack" style={{ gap: 4 }}>
            <li>your dancer, @{me.data.handle}, and your studio</li>
            <li>everything you shared, your library, collections and training days</li>
            <li>your friendships, pokes and settings</li>
            <li>your sign-in</li>
          </ul>
          <p className="muted">Reports you sent stay with our moderators. There’s no undo.</p>
          <button type="button" className="btn btn-block lx-danger" onClick={() => setAsking(true)} data-testid="delete-start">
            Delete my account
          </button>
          <button type="button" className="btn btn-block" onClick={() => navigate('/settings')}>Keep my account</button>
        </>
      )}
      {asking && (
        <div className="lx-sheet-backdrop" onClick={() => setAsking(false)}>
          <div className="lx-sheet" role="alertdialog" aria-modal="true" aria-labelledby="del-title" aria-describedby="del-text"
            onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && setAsking(false)}>
            <h2 id="del-title">Delete everything?</h2>
            <p id="del-text">Your dancer, studio and training days will be gone for good.</p>
            {del.isError && <p role="alert">That didn’t work. Please try again.</p>}
            <div className="lx-actions">
              <button type="button" className="btn" autoFocus onClick={() => setAsking(false)}>Cancel</button>
              <button type="button" className="btn lx-danger" disabled={del.isPending} onClick={() => del.mutate()} data-testid="delete-confirm">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </Screen>
  )
}
