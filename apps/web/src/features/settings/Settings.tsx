// WS-LAUNCH: /settings. Reminders, the Blocked list, the privacy page and
// terms, and deleting your account.
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useDataClient } from '../../data/context.ts'
import { useAccount, useHistoryShared, useMe, useMyLocation, useSetHistoryShared } from '../../data/hooks.ts'
import { Screen } from '../../ui/Screen.tsx'
import { SaveProgressCard } from './SaveProgressCard.tsx'
import '../block/block.css'
import '../social/social.css'

const ROWS = [
  { to: '/settings/reminders', label: 'Reminders', hint: 'Gentle nudges, only if you want them' },
  { to: '/settings/blocked', label: 'Blocked', hint: 'People you blocked, and unblocking' },
  { to: '/settings/bug', label: 'Report a bug', hint: 'Something broken? Tell us what happened' },
  { to: '/privacy', label: 'Privacy', hint: 'What we keep, and what others can see' },
  { to: '/terms', label: 'Terms', hint: 'The few house rules' },
] as const

export function Settings() {
  const me = useMe()
  const account = useAccount()
  const location = useMyLocation()
  // Not signed in (Not now, at the end of onboarding): it's all on this phone. Logging out would lose it.
  const guest = account.data?.via === 'guest'
  return (
    <Screen name="settings" title="Settings" action={me.data && account.data && !guest ? <LogOut /> : undefined}>
      <SaveProgressCard />
      <nav aria-label="Settings">
        <ul className="list lx-menu">
          {me.data && !guest && (
            <li>
              <Link to="/settings/email" className="list-row" data-testid="settings-email">
                <span className="grow stack" style={{ gap: 2, minWidth: 0 }}>
                  <b>Email</b>
                  <small className="muted" style={{ overflowWrap: 'anywhere' }}>{account.data ? account.data.email ?? 'Not added yet' : ' '}</small>
                </span>
                <span aria-hidden="true">›</span>
              </Link>
            </li>
          )}
          {me.data && (
            <li>
              <Link to="/settings/location" className="list-row" data-testid="settings-location">
                <span className="grow stack" style={{ gap: 2 }}>
                  <b>Location</b>
                  <small className="muted">{location.data ? `${location.data.label}: your Local board` : 'Not set: for your Local board'}</small>
                </span>
                <span aria-hidden="true">›</span>
              </Link>
            </li>
          )}
          {me.data && <li><ShareHistory /></li>}
          <li>
            <Link to="/settings/smart" className="list-row" data-testid="settings-smart">
              <span className="grow stack" style={{ gap: 2 }}>
                <b>Smart practice</b>
                <small className="muted">How many drills it picks, and from where</small>
              </span>
              <span aria-hidden="true">›</span>
            </Link>
          </li>
          {me.data && (
            <li>
              <Link to="/settings/ai" className="list-row" data-testid="settings-ai">
                <span className="grow stack" style={{ gap: 2 }}>
                  <b>Connect an AI</b>
                  <small className="muted">Let Claude or another assistant use your drills</small>
                </span>
                <span aria-hidden="true">›</span>
              </Link>
            </li>
          )}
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

/** Off unless you turn it on: friends see how your drills felt and when, on your drills and studio. */
function ShareHistory() {
  const shared = useHistoryShared()
  const set = useSetHistoryShared()
  const on = set.isPending ? set.variables : shared.data ?? false
  return (
    <div className="list-row" data-testid="settings-share-history">
      <span className="grow stack" style={{ gap: 2 }}>
        <b id="share-history-label">Share my practice history</b>
        <small className="muted">Friends see how your drills felt, and when</small>
      </span>
      <button
        type="button"
        role="switch"
        className="switch"
        aria-checked={!!on}
        aria-label="Share my practice history with friends"
        disabled={shared.isPending}
        onClick={() => set.mutate(!on)}
      >
        <span className="switch-track"><span className="switch-knob" /></span>
      </button>
    </div>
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
    <span className="share-action-wrap">
      <button type="button" className="btn share-action" disabled={state === 'busy'} onClick={() => void logOut()} data-testid="log-out">
        {state === 'busy' ? 'Logging out…' : 'Log out'}
      </button>
      {state === 'error' && <span className="share-action-status" role="alert">Couldn’t log out. Try again.</span>}
    </span>
  )
}

