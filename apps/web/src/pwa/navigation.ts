// Which navigations are app routes (TECH_DESIGN.md section 5). The service
// worker answers these with the cached app shell (index.html), online or off;
// any other navigation goes to the network and falls back to offline.html.
// Keep in step with src/app/routes.tsx: test/pwa-navigation.test.ts checks
// every route in e2e/routes.ts against this list.

const APP_ROUTES: RegExp[] = [
  /^\/$/,
  /^\/u\/[^/]+$/,
  /^\/start(\/[^/]+)?$/,
  /^\/login$/,
  /^\/(friends|map)(\/search)?$/,
  /^\/s\/[^/]+$/,
  /^\/e\/[^/]+$/,
  /^\/c\/[^/]+$/,
  /^\/e\/code\/[^/]+$/,
  /^\/find$/,
  /^\/scan$/,
  /^\/train(\/(play|practice))?$/,
  /^\/library(\/add|\/import)?$/,
  /^\/discover$/,
  /^\/circuits\/new$/,
  /^\/ranks(\/me|\/log)?$/,
  /^\/leaderboards(\/(friends|local|scene|global))?$/,
  /^\/share\/[^/]+$/,
  /^\/shared\/[^/]+$/,
  /^\/settings\/reminders$/,
  /^\/settings(\/(blocked|delete|email|location|bug))?$/, // WS-LAUNCH
  /^\/(privacy|terms)$/, // WS-LAUNCH
  /^\/admin(\/reports|\/bugs|\/events|\/people)?$/, // WS-LAUNCH, admin portal
  /^\/dev\/pixel$/,
]

/** True for a path the SPA renders. A trailing slash is ignored; the query string is not part of `pathname`. */
export function isAppRoute(pathname: string): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return APP_ROUTES.some((r) => r.test(p))
}
