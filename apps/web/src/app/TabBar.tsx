import { Link } from 'react-router'
import { Icon } from '../pixel/icons.tsx'
import { TABS, type TabId } from './tabs.ts'

/** The bottom tab bar (canvas "Tab bar"). `active` is the tab whose area the current route is in. */
export function TabBar({ active }: { active: TabId | null }) {
  return (
    <nav aria-label="Main" className="tabbar" data-testid="tabbar">
      {TABS.map((t) => (
        <Link key={t.id} to={t.to} className="tab" aria-current={t.id === active ? 'page' : undefined}>
          <Icon name={t.icon} size={24} />
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
