import { Outlet, ScrollRestoration, useMatches } from 'react-router'
import { useMe } from '../data/hooks.ts'
import { TabBar } from './TabBar.tsx'
import type { TabId } from './tabs.ts'

/** Route `handle` data. `tab` puts a route in a tab's area: that tab lights up. */
export interface RouteHandle {
  tab?: TabId
}

/** Routes in the four tabbed areas: content plus the bottom tab bar, shown only once you have a dancer. */
export function TabLayout() {
  const matches = useMatches()
  const signedIn = !!useMe().data
  const active = [...matches].reverse().map((m) => (m.handle as RouteHandle | undefined)?.tab).find(Boolean) ?? null
  return (
    <div className={signedIn ? 'app has-tabs' : 'app'}>
      <Outlet />
      {signedIn && <TabBar active={active} />}
      <ScrollRestoration />
    </div>
  )
}

/** Full-screen routes with no tab bar: onboarding, landing, scan, the drill player, and focused tasks. */
export function BareLayout() {
  return (
    <div className="app">
      <Outlet />
      <ScrollRestoration />
    </div>
  )
}
