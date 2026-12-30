// WS-LAUNCH: DELETE /account. Deletes everything that is yours: your profile
// and everything under it (settings, library, drills, sessions, days, places,
// blocks, stats), your handle, your items and circuits, your friendships,
// pokes to and from you, your nearby entry, your Local board location and
// board, your share ids, your AI keys, and finally your
// sign-in. Reports you sent stay with the moderators, without your profile.
// Check-ins expire on their own within hours (TTL).
import { Hono } from 'hono'
import { deleteAccount } from '@8bit/shared/accountData'
import type { Env } from '../http.ts'

export { deleteAccount }

export const accountRoutes = new Hono<Env>().delete('/account', async (c) => {
  const uid = c.get('uid')
  const { db, auth, log } = c.var.deps
  await deleteAccount(db, uid)
  if (auth.deleteUser) {
    try {
      await auth.deleteUser(uid)
    } catch (err) {
      // The data is gone either way; a leftover sign-in has nothing behind it.
      log({ severity: 'WARNING', message: 'account: auth user not deleted', uid, error: err instanceof Error ? err.message : String(err) })
    }
  }
  return c.json({ ok: true as const })
})
