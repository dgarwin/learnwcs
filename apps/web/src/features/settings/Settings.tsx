// WS-LAUNCH: /settings. Reminders, the Blocked list, the privacy page and
// terms, and deleting your account.
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useDataClient } from '../../data/context.ts'
import { useMe } from '../../data/hooks.ts'
import { Screen } from '../../ui/Screen.tsx'
import '../block/block.css'

const ROWS = [
  { to: '/settings/reminders', label: 'Reminders', hint: 'Gentle nudges, only if you want them' },
  { to: '/settings/blocked', label: 'Blocked', hint: 'People you blocked, and unblocking' },
  { to: '/privacy', label: 'Privacy', hint: 'What we keep, and what others can see' },
  { to: '/terms', label: 'Terms', hint: 'The few house rules' },
] as const

export function Settings() {
  const me = useMe()
  return (
    <Screen name="settings" title="Settings" back={me.data ? `/s/${me.data.id}` : '/'}>
      <nav aria-label="Settings">
        <ul className="list lx-menu">
          {ROWS.map((r) => (
            <li key={r.to}>
              <Link to={r.to} className="list-row">
                <span className="grow stack" style={{ gap: 2 }}>
                  <b>{r.label}</b>
                  <small className="muted">{r.hint}</small>
                </span>
                <span aria-hidden="true">›</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {me.data && <LogOut />}
      {me.data && (
        <ul className="list lx-menu" style={{ marginTop: 24 }}>
          <li>
            <Link to="/settings/delete" className="list-row">
              <span className="grow stack" style={{ gap: 2 }}>
                <b>Delete my account</b>
                <small className="muted">Remove your dancer and everything in it</small>
              </span>
              <span aria-hidden="true">›</span>
            </Link>
          </li>
        </ul>
      )}
    </Screen>
  )
}

/** Logs out of this device. Nothing is deleted: logging back in brings it all back. */
function LogOut() {
  const client = useDataClient()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle')

  async function logOut() {
    setState('busy')
    try {
      await client.signOut()
      qc.clear()
      await navigate('/', { replace: true })
    } catch {
      setState('error')
    }
  }

  return (
    <div className="stack" style={{ gap: 8, marginTop: 16 }}>
      <button type="button" className="btn btn-block" disabled={state === 'busy'} onClick={() => void logOut()} data-testid="log-out">
        {state === 'busy' ? 'Logging out…' : 'Log out'}
      </button>
      {state === 'error' && <p className="muted" role="alert">We couldn’t log you out just now. Please try again.</p>}
    </div>
  )
}
