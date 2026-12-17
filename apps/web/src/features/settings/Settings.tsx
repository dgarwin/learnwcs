// WS-LAUNCH: /settings. Reminders, the Blocked list, the privacy page and
// terms, and deleting your account.
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useDataClient } from '../../data/context.ts'
import type { Focus } from '@8bit/shared'
import { useAccount, useMe, useSaveMe } from '../../data/hooks.ts'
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
  const account = useAccount()
  return (
    <Screen name="settings" title="Settings" action={me.data ? <LogOut /> : undefined}>
      {me.data && <OpensOn focus={me.data.focus ?? 'friends'} />}
      <nav aria-label="Settings">
        <ul className="list lx-menu">
          {me.data && (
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

const FOCI: { value: Focus; label: string }[] = [
  { value: 'friends', label: 'Map' },
  { value: 'train', label: 'Train' },
]

/** Which page the app opens on: the map (friends) or Train (dancing). */
function OpensOn({ focus }: { focus: Focus }) {
  const save = useSaveMe()
  const [picked, setPicked] = useState<Focus>(focus)
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', marginBottom: 16 }} data-testid="opens-on">
      <span className="grow stack" style={{ gap: 2 }}>
        <b>Open the app on</b>
        <small className="muted">Map for friends, Train for dancing</small>
      </span>
      <span role="group" aria-label="Open the app on" style={{ display: 'inline-flex', gap: 4 }}>
        {FOCI.map((f) => (
          <button
            key={f.value}
            type="button"
            className="chip"
            aria-pressed={picked === f.value}
            data-testid={`opens-on-${f.value}`}
            disabled={save.isPending}
            onClick={() => {
              setPicked(f.value)
              save.mutate({ focus: f.value }, { onError: () => setPicked(focus) })
            }}
          >
            {f.label}
          </button>
        ))}
      </span>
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
