/**
 * Signing in as someone else (a sign-in link for another email, without
 * logging out first) must not show the last account's dancer, studio or
 * pictures. `onSwitch` runs when the signed-in uid changes from one account to
 * another; signing in from signed out, or a guest saving their account (same
 * uid), changes nothing.
 */
export function watchAccountSwitch(onUser: (cb: (uid: string | null) => void) => () => void, onSwitch: () => void): () => void {
  let last: string | null | undefined
  return onUser((uid) => {
    if (last && uid && uid !== last) onSwitch()
    if (uid) last = uid
  })
}
