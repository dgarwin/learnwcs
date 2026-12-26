// Guest clean-up: dancers with no sign-in are deleted after 7 days of not
// opening the app; signed-in ones, and guests seen lately, never are.
import type { Firestore } from 'firebase-admin/firestore'
import { describe, expect, it } from 'vitest'
import { GUEST_IDLE_DAYS, MAX_PER_RUN, isIdleGuest, lastActive, sweepGuests, type GuestUser } from '../src/guests/job.ts'

const NOW = new Date('2026-12-26T12:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toUTCString()
const guest = (uid: string, active: number, made = 30): GuestUser => ({
  uid, providerData: [], metadata: { creationTime: daysAgo(made), lastSignInTime: daysAgo(made), lastRefreshTime: daysAgo(active) },
})
const google = (uid: string, active: number): GuestUser => ({ ...guest(uid, active), providerData: [{ providerId: 'google.com' }] })

function fakeAuth(users: GuestUser[], pageSize = 2) {
  const deleted: string[] = []
  return {
    deleted,
    async listUsers(_n: number, token?: string) {
      const at = token ? Number(token) : 0
      const next = at + pageSize
      return { users: users.slice(at, next), pageToken: next < users.length ? String(next) : undefined }
    },
    async deleteUser(uid: string) {
      deleted.push(uid)
    },
  }
}

describe('idle guests', () => {
  it('is 7 days since the app was last open, for guests only', () => {
    expect(GUEST_IDLE_DAYS).toBe(7)
    expect(isIdleGuest(guest('a', 8), NOW)).toBe(true)
    expect(isIdleGuest(guest('a', 7), NOW)).toBe(true)
    expect(isIdleGuest(guest('a', 6.9), NOW)).toBe(false)
    // Made long ago but opened yesterday: kept.
    expect(isIdleGuest(guest('a', 1, 200), NOW)).toBe(false)
    expect(isIdleGuest(google('g', 400), NOW)).toBe(false)
    // Never refreshed: counts from the sign-in.
    expect(lastActive({ uid: 'n', providerData: [], metadata: { creationTime: daysAgo(9), lastRefreshTime: null } })).toBe(Date.parse(daysAgo(9)))
  })

  it('deletes their data and then the sign-in, across pages; others stay', async () => {
    const auth = fakeAuth([guest('old1', 10), google('g', 90), guest('fresh', 2), guest('old2', 8), guest('new', 0, 0)])
    const data: string[] = []
    const stats = await sweepGuests({} as Firestore, auth, NOW, () => {}, async (_db, uid) => { data.push(uid) })
    expect(stats).toEqual({ checked: 5, deleted: 2, failed: 0 })
    expect(data).toEqual(['old1', 'old2'])
    expect(auth.deleted).toEqual(['old1', 'old2'])
  })

  it('keeps the sign-in when the data could not be deleted, and tries again next run', async () => {
    const auth = fakeAuth([guest('stuck', 10), guest('ok', 10)])
    const logs: Record<string, unknown>[] = []
    const stats = await sweepGuests({} as Firestore, auth, NOW, (e) => logs.push(e), async (_db, uid) => {
      if (uid === 'stuck') throw new Error('busy')
    })
    expect(stats).toMatchObject({ deleted: 1, failed: 1 })
    expect(auth.deleted).toEqual(['ok'])
    expect(logs[0]).toMatchObject({ uid: 'stuck', error: 'busy' })
  })

  it('stops at a few hundred a run', async () => {
    const auth = fakeAuth(Array.from({ length: MAX_PER_RUN + 5 }, (_, i) => guest(`g${i}`, 10)), 1000)
    const stats = await sweepGuests({} as Firestore, auth, NOW, () => {}, async () => {})
    expect(stats.deleted).toBe(MAX_PER_RUN)
  })
})
