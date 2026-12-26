// Guest clean-up. Signing in is optional (Not now, at the end of onboarding),
// which keeps a dancer on an anonymous account. One that hasn't been used for
// GUEST_IDLE_DAYS is deleted, data first, then the sign-in. Used means the app
// was open: Firebase Auth refreshes the sign-in at least hourly while it is,
// which is the account's lastRefreshTime. Signed-in accounts are never touched.
import type { Firestore } from 'firebase-admin/firestore'
import { deleteAccount } from '@8bit/shared/accountData'

export const GUEST_IDLE_DAYS = 7
const DAY_MS = 86_400_000
/** At most this many a run, so one run fits its timeout; the rest go next time. */
export const MAX_PER_RUN = 300

/** The parts of a firebase-admin UserRecord this needs. */
export interface GuestUser {
  uid: string
  providerData: readonly unknown[]
  metadata: { creationTime: string; lastSignInTime?: string | null; lastRefreshTime?: string | null }
}

export interface GuestAuth {
  listUsers(maxResults: number, pageToken?: string): Promise<{ users: GuestUser[]; pageToken?: string }>
  deleteUser(uid: string): Promise<void>
}

/** Anonymous: no Google, no email, no provider of any kind. */
export const isGuest = (u: GuestUser) => u.providerData.length === 0

/** When the account was last used (or made, if never since). */
export function lastActive(u: GuestUser): number {
  const times = [u.metadata.lastRefreshTime, u.metadata.lastSignInTime, u.metadata.creationTime]
    .map((t) => (t ? Date.parse(t) : NaN))
    .filter((t) => Number.isFinite(t))
  return times.length ? Math.max(...times) : Date.now()
}

export const isIdleGuest = (u: GuestUser, now: Date) => isGuest(u) && now.getTime() - lastActive(u) >= GUEST_IDLE_DAYS * DAY_MS

export interface SweepStats {
  checked: number
  deleted: number
  failed: number
}

export async function sweepGuests(
  db: Firestore,
  auth: GuestAuth,
  now: Date,
  log: (e: Record<string, unknown>) => void = () => {},
  deleteData: (db: Firestore, uid: string) => Promise<void> = deleteAccount,
): Promise<SweepStats> {
  const stats: SweepStats = { checked: 0, deleted: 0, failed: 0 }
  let pageToken: string | undefined
  do {
    const page = await auth.listUsers(1000, pageToken)
    for (const u of page.users) {
      stats.checked++
      if (!isIdleGuest(u, now)) continue
      if (stats.deleted + stats.failed >= MAX_PER_RUN) return stats
      try {
        await deleteData(db, u.uid)
        await auth.deleteUser(u.uid)
        stats.deleted++
      } catch (err) {
        stats.failed++
        log({ severity: 'WARNING', message: 'guests: not deleted', uid: u.uid, error: err instanceof Error ? err.message : String(err) })
      }
    }
    pageToken = page.pageToken
  } while (pageToken)
  return stats
}
