// /admin: the moderators' portal. Reports, dances (events) and people (coaches).
import { Link } from 'react-router'
import { Screen } from '../../ui/Screen.tsx'
import '../block/block.css'

const SECTIONS = [
  { to: '/admin/reports', title: 'Reports', text: 'What people flagged: dismiss it or hide it' },
  { to: '/admin/bugs', title: 'Bugs', text: 'Bug reports from the app, with the screens and errors' },
  { to: '/admin/events', title: 'Dances', text: 'Add a dance or change its night, time and place' },
  { to: '/admin/people', title: 'People', text: 'Find a dancer and make them a coach' },
] as const

export function AdminHome() {
  return (
    <Screen name="admin" title="Admin" back="/settings">
      <ul className="list" data-testid="admin-sections">
        {SECTIONS.map((s) => (
          <li key={s.to}>
            <Link to={s.to} className="list-row">
              <span className="grow stack" style={{ gap: 2 }}>
                <b>{s.title}</b>
                <span className="muted" style={{ fontSize: 14 }}>{s.text}</span>
              </span>
              <span aria-hidden="true">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </Screen>
  )
}
