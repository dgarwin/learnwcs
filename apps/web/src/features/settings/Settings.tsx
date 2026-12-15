// WS-LAUNCH: /settings. Reminders, the Blocked list, the privacy page and
// terms, and deleting your account.
import { Link } from 'react-router'
import { Screen } from '../../ui/Screen.tsx'
import '../block/block.css'

const ROWS = [
  { to: '/settings/reminders', label: 'Reminders', hint: 'Gentle nudges, only if you want them' },
  { to: '/settings/blocked', label: 'Blocked', hint: 'People you blocked, and unblocking' },
  { to: '/privacy', label: 'Privacy', hint: 'What we keep, and what others can see' },
  { to: '/terms', label: 'Terms', hint: 'The few house rules' },
  { to: '/settings/delete', label: 'Delete my account', hint: 'Remove your dancer and everything in it' },
] as const

export function Settings() {
  return (
    <Screen name="settings" title="Settings" back="/">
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
    </Screen>
  )
}
