// Where to go once logged in, when a share link sent you to log in: kept on
// the device, since an email sign-in link comes back to /login on its own.
export const AFTER_LOGIN = '8bit.afterLogin'

/** The page to return to after logging in, once (only a share link's page). */
export function takeAfterLogin(): string | null {
  try {
    const to = localStorage.getItem(AFTER_LOGIN)
    localStorage.removeItem(AFTER_LOGIN)
    return to && /^\/shared\/[A-Za-z0-9_-]{1,80}(\?save=1)?$/.test(to) ? to : null
  } catch {
    return null
  }
}
