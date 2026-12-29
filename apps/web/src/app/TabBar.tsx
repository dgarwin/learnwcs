import { Link } from 'react-router'
import { Icon } from '../pixel/icons.tsx'
import { MAIN_TAB, TABS, type TabId } from './tabs.ts'

/** The bottom tab bar (canvas "Tab bar"), Train big in the middle. `active` is the tab whose area the current route is in. */
export function TabBar({ active }: { active: TabId | null }) {
  return (
    <nav aria-label="Main" className="tabbar" data-testid="tabbar">
      {TABS.map((t) => (
        <Link key={t.id} to={t.to} className={t.id === MAIN_TAB ? 'tab tab-main' : 'tab'} aria-current={t.id === active ? 'page' : undefined}>
          {t.id === MAIN_TAB ? <span className="tab-main-disc"><Icon name={t.icon} size={30} /></span> : <Icon name={t.icon} size={24} />}
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
