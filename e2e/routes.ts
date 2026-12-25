// Every route in TECH_DESIGN.md section 5, with a concrete path into the seed
// world, the screen test id it must render, and whether it shows the tab bar.
// Used by the Playwright spec and by the router unit test in apps/web.
export interface RouteCase {
  path: string
  testid: string
  tabbar: boolean
}

export const ROUTES: RouteCase[] = [
  { path: '/u/maya', testid: 'screen-landing', tabbar: false },
  { path: '/login', testid: 'screen-login', tabbar: false },
  { path: '/start', testid: 'screen-start-dancer', tabbar: false },
  { path: '/start/move', testid: 'screen-start-move', tabbar: false },
  { path: '/start/learn', testid: 'screen-start-learn', tabbar: false },
  { path: '/start/catchphrase', testid: 'screen-start-catchphrase', tabbar: false },
  { path: '/start/studio', testid: 'screen-start-studio', tabbar: false },
  { path: '/start/save', testid: 'screen-start-save', tabbar: false },
  { path: '/start/visit?from=maya', testid: 'screen-start-visit', tabbar: false },
  { path: '/start/card', testid: 'screen-start-card', tabbar: false },
  { path: '/', testid: 'screen-train', tabbar: true },
  { path: '/friends', testid: 'screen-map', tabbar: true },
  { path: '/map', testid: 'screen-map', tabbar: true },
  { path: '/friends/search', testid: 'screen-map-search', tabbar: false },
  { path: '/map/search', testid: 'screen-map-search', tabbar: false },
  { path: '/s/u_maya', testid: 'screen-studio', tabbar: true },
  { path: '/e/ev_bop', testid: 'screen-event', tabbar: true },
  { path: '/e/code/BOPNIGHT', testid: 'screen-event-added', tabbar: false },
  { path: '/find', testid: 'screen-find', tabbar: true },
  { path: '/scan', testid: 'screen-scan', tabbar: false },
  { path: '/train', testid: 'screen-train', tabbar: true },
  { path: '/train/play', testid: 'screen-train-play', tabbar: false },
  { path: '/library', testid: 'screen-library', tabbar: true },
  { path: '/library/add', testid: 'screen-library-add', tabbar: false },
  { path: '/library/add?edit=it_me_frame', testid: 'screen-library-add', tabbar: false },
  { path: '/c/it_maya_bop', testid: 'screen-content', tabbar: false },
  { path: '/shared/sh_maya_warmup', testid: 'screen-shared', tabbar: false },
  { path: '/circuits/new', testid: 'screen-circuit-new', tabbar: false },
  { path: '/train/practice', testid: 'screen-train-practice', tabbar: false },
  { path: '/circuits/new?edit=ci_rio_warmup', testid: 'screen-circuit-new', tabbar: false },
  { path: '/ranks', testid: 'screen-ranks-me', tabbar: true },
  { path: '/ranks?board=friends', testid: 'screen-ranks-board', tabbar: true },
  { path: '/leaderboards', testid: 'screen-ranks', tabbar: true },
  { path: '/leaderboards/local', testid: 'screen-ranks-board', tabbar: true },
  { path: '/leaderboards/global', testid: 'screen-ranks-board', tabbar: true },
  { path: '/ranks/me', testid: 'screen-ranks-me', tabbar: true },
  { path: '/ranks/log', testid: 'screen-practice-log', tabbar: true },
  { path: '/share/card', testid: 'screen-share', tabbar: false },
  { path: '/share/board', testid: 'screen-share', tabbar: false },
  { path: '/settings/reminders', testid: 'screen-reminders', tabbar: false },
  // ---- WS-LAUNCH ----
  { path: '/settings', testid: 'screen-settings', tabbar: true },
  { path: '/settings/blocked', testid: 'screen-blocked', tabbar: false },
  { path: '/settings/delete', testid: 'screen-delete-account', tabbar: false },
  { path: '/settings/email', testid: 'screen-settings-email', tabbar: false },
  { path: '/settings/location', testid: 'screen-settings-location', tabbar: false },
  { path: '/settings/bug', testid: 'screen-settings-bug', tabbar: false },
  { path: '/privacy', testid: 'screen-privacy', tabbar: false },
  { path: '/terms', testid: 'screen-terms', tabbar: false },
  { path: '/admin/reports', testid: 'screen-admin-reports', tabbar: false },
  { path: '/admin/bugs', testid: 'screen-admin-bugs', tabbar: false },
  { path: '/admin', testid: 'screen-admin', tabbar: false },
  { path: '/admin/events', testid: 'screen-admin-events', tabbar: false },
  { path: '/admin/people', testid: 'screen-admin-people', tabbar: false },
  // ---- end WS-LAUNCH ----
]

/** A file-system-safe name for a route's screenshot. */
export const shotName = (path: string) =>
  (path === '/' ? 'home' : path.replace(/^\//, '').replace(/[/?=&]+/g, '_')) + '.png'
