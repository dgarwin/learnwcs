// Security rules tests (TECH_DESIGN.md section 10, Gate 1 "Security rules").
// Runs against the Firestore emulator: npm run test:rules (emulator running)
// or npm run test:emulator (starts it). Skipped when FIRESTORE_EMULATOR_HOST is unset.
//
// The emulator is loaded with the SEED world before each test. In it, u_me
// and u_maya are friends; u_omar is friends with no one.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, type Firestore,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED, drillNotes, srs } from '@8bit/shared'
import type { CircuitDoc, ItemDoc, UserDoc } from '@8bit/shared'
import { seedDocs } from '../../scripts/seed/paths.ts'

const host = process.env.FIRESTORE_EMULATOR_HOST
const NOW = '2026-12-14T18:00:00.000Z'

let env: RulesTestEnvironment

const as = (uid: string): Firestore => env.authenticatedContext(uid).firestore() as unknown as Firestore
const anon = (): Firestore => env.unauthenticatedContext().firestore() as unknown as Firestore

const newUser = (handle: string, over: Partial<UserDoc> = {}): UserDoc => ({
  ...SEED.users.u_me, handle, createdAt: NOW, ...over,
})
const newItem = (owner: string, over: Partial<ItemDoc> = {}): ItemDoc => ({
  owner: { kind: 'user', id: owner }, type: 'drill', title: 'A drill', text: 'hi', durationSec: 60, tags: ['x'],
  inStudio: true, visibility: 'friends', createdAt: NOW, ...over,
})
const newCircuit = (owner: string, over: Partial<CircuitDoc> = {}): CircuitDoc => ({
  owner: { kind: 'user', id: owner }, name: 'Warm-up', steps: [{ itemId: 'it_rio_anchor', seconds: 60 }],
  published: false, totalSec: 60, createdAt: NOW, ...over,
})

describe.skipIf(!host)('firestore.rules', () => {
  beforeAll(async () => {
    const [h, port] = host!.split(':')
    env = await initializeTestEnvironment({
      projectId: 'demo-8bitwcs',
      firestore: {
        host: h,
        port: Number(port),
        rules: readFileSync(fileURLToPath(new URL('../firestore.rules', import.meta.url)), 'utf8'),
      },
    })
  })
  afterAll(async () => {
    await env?.cleanup()
  })
  beforeEach(async () => {
    await env.clearFirestore()
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await Promise.all(seedDocs().map((d) => setDoc(doc(db as unknown as Firestore, d.path), d.data)))
      // A handle claimed (by the api) for a brand-new user with no profile yet.
      await setDoc(doc(db as unknown as Firestore, 'handles/newbie'), { uid: 'u_new' })
    })
  })

  // ---------- owners write their own data; others are denied ----------

  describe('profiles', () => {
    it('allows a new user to create their profile with the handle they claimed', async () => {
      await assertSucceeds(setDoc(doc(as('u_new'), 'users/u_new'), newUser('newbie')))
    })
    it('denies creating a profile with a handle someone else owns', async () => {
      await assertFails(setDoc(doc(as('u_new'), 'users/u_new'), newUser('maya')))
    })
    it('denies creating a profile with an unclaimed handle', async () => {
      await assertFails(setDoc(doc(as('u_new'), 'users/u_new'), newUser('nobody_here')))
    })
    it('allows the owner to update their profile', async () => {
      await assertSucceeds(updateDoc(doc(as('u_me'), 'users/u_me'), { catchphrase: 'New line', studio: { room: 'loft' } }))
    })
    it('denies another user writing my profile', async () => {
      await assertFails(updateDoc(doc(as('u_maya'), 'users/u_me'), { catchphrase: 'hacked' }))
      await assertFails(setDoc(doc(as('u_maya'), 'users/u_new'), newUser('newbie')))
    })
    it('denies changing the handle after create', async () => {
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { handle: 'dani2' }))
    })
    it('denies changing createdAt', async () => {
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { createdAt: NOW }))
    })
    it('allows up to 4 https social links, and nothing else', async () => {
      const me = doc(as('u_me'), 'users/u_me')
      await assertSucceeds(updateDoc(me, { links: ['https://instagram.com/me', 'https://tiktok.com/@me', 'https://youtube.com/@me', 'https://me.example.com'] }))
      await assertFails(updateDoc(me, { links: ['https://a.com', 'https://b.com', 'https://c.com', 'https://d.com', 'https://e.com'] }))
      await assertFails(updateDoc(me, { links: ['http://instagram.com/me'] }))
      await assertFails(updateDoc(me, { links: ['javascript:alert(1)'] }))
      await assertFails(updateDoc(me, { links: [] }))
      await assertFails(updateDoc(me, { links: 'https://instagram.com/me' }))
    })

    it('allows a 40-character catchphrase and denies 41', async () => {
      await assertSucceeds(updateDoc(doc(as('u_me'), 'users/u_me'), { catchphrase: 'x'.repeat(40) }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { catchphrase: 'x'.repeat(41) }))
    })
    it('denies an unknown field', async () => {
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { isAdmin: true }))
      await assertFails(setDoc(doc(as('u_new'), 'users/u_new'), { ...newUser('newbie'), extra: 1 }))
    })
    it('denies a nested unknown field', async () => {
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, hat: '#000000' } }))
    })
    it('denies wrong types', async () => {
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { role: 5 }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { role: 'boss' }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { catchphrase: 42 }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, hairLong: 'yes' } }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, skin: 'red' } }))
      // Chains: up to five, each gold or silver.
      await assertSucceeds(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, chains: ['gold', 'silver', 'gold', 'gold', 'silver'] } }))
      await assertSucceeds(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, chains: [] } }))
      // A crop top is a yes or no; nothing else.
      await assertSucceeds(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, crop: true } }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, crop: 'yes' } }))
      await assertSucceeds(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, hairLong: false, bald: true } }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, bald: 'yes' } }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, chains: ['gold', 'gold', 'gold', 'gold', 'gold', 'gold'] } }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, chains: ['gold', 'bronze'] } }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { sprite: { ...SEED.users.u_me.sprite, chains: 'gold' } }))
    })
    it('denies a missing field', async () => {
      const { homeScene: _drop, ...partial } = newUser('newbie')
      await assertFails(setDoc(doc(as('u_new'), 'users/u_new'), partial))
    })
    it('denies deleting a profile', async () => {
      await assertFails(deleteDoc(doc(as('u_me'), 'users/u_me')))
    })
    it('lets me and my friends read my profile, and no one else', async () => {
      await assertSucceeds(getDoc(doc(as('u_me'), 'users/u_me')))
      await assertSucceeds(getDoc(doc(as('u_maya'), 'users/u_me')))
      await assertFails(getDoc(doc(as('u_omar'), 'users/u_me')))
      await assertFails(getDoc(doc(anon(), 'users/u_me')))
    })
    it('lets anyone signed in read a coach, so starter drills show who made them', async () => {
      await assertSucceeds(getDoc(doc(as('u_omar'), 'users/u_wren')))
      await assertFails(getDoc(doc(anon(), 'users/u_wren')))
    })
  })

  // ---- WS-MAP: coach is admin-set only ----
  describe('coach flag', () => {
    it('denies creating a profile with coach set, true or false', async () => {
      await assertFails(setDoc(doc(as('u_new'), 'users/u_new'), newUser('newbie', { coach: true })))
      await assertFails(setDoc(doc(as('u_new'), 'users/u_new'), newUser('newbie', { coach: false })))
    })
    it('denies an owner making themselves a coach', async () => {
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { coach: true }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me'), { ...SEED.users.u_me, coach: true }))
    })
    it('keeps coach: true through a coach\'s own updates, partial or whole', async () => {
      await assertSucceeds(updateDoc(doc(as('u_rio'), 'users/u_rio'), { catchphrase: 'Frame first' }))
      await assertSucceeds(setDoc(doc(as('u_rio'), 'users/u_rio'), { ...SEED.users.u_rio, catchphrase: 'Breathe' }))
      let snap: unknown
      await env.withSecurityRulesDisabled(async (ctx) => {
        snap = (await getDoc(doc(ctx.firestore() as unknown as Firestore, 'users/u_rio'))).data()
      })
      expect(snap).toMatchObject({ coach: true, catchphrase: 'Breathe' })
    })
    it('denies a coach removing or changing the flag', async () => {
      const { coach: _c, ...noCoach } = SEED.users.u_rio
      await assertFails(setDoc(doc(as('u_rio'), 'users/u_rio'), noCoach))
      await assertFails(updateDoc(doc(as('u_rio'), 'users/u_rio'), { coach: false }))
      await assertFails(updateDoc(doc(as('u_rio'), 'users/u_rio'), { coach: 'yes' }))
    })
  })

  describe('settings', () => {
    const settings = SEED.settings.u_me
    it('allows the owner to write and read settings', async () => {
      await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/private/settings'), { ...settings, email: 'dani@example.com' }))
      await assertSucceeds(getDoc(doc(as('u_me'), 'users/u_me/private/settings')))
    })
    it('denies another user reading or writing my settings', async () => {
      await assertFails(getDoc(doc(as('u_maya'), 'users/u_me/private/settings')))
      await assertFails(setDoc(doc(as('u_maya'), 'users/u_me/private/settings'), settings))
    })
    it('denies invalid settings', async () => {
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/private/settings'), { ...settings, pushTokens: Array(11).fill('t') }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/private/settings'), { ...settings, reminders: { ...settings.reminders, days: ['funday'] } }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/private/settings'), { ...settings, reminders: { ...settings.reminders, time: '25:00' } }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/private/settings'), { ...settings, admin: true }))
    })
  })

  describe('library and sessions', () => {
    const lib = { kind: 'item', id: 'it_maya_bop', tags: ['anchor'], savedAt: NOW }
    const session = { startedAt: NOW, seconds: 60, kind: 'item', items: ['it_rio_anchor'], tz: 'America/New_York' }

    it('allows the owner to write their library', async () => {
      await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/library/it_maya_bop'), lib))
      await assertSucceeds(deleteDoc(doc(as('u_me'), 'users/u_me/library/it_maya_bop')))
    })
    it('denies another user writing my library', async () => {
      await assertFails(setDoc(doc(as('u_maya'), 'users/u_me/library/it_maya_bop'), lib))
      await assertFails(getDoc(doc(as('u_maya'), 'users/u_me/library/it_rio_anchor')))
    })
    it('denies a library entry whose id does not match its document', async () => {
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/library/other'), lib))
    })
    it('denies drill states: smart drills are gone', async () => {
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/drills/it_rio_anchor'), { ease: 2.5, intervalDays: 1, reps: 1, due: NOW, lastRating: 'right' }))
      await assertFails(getDoc(doc(as('u_me'), 'users/u_me/drills/it_rio_anchor')))
    })
    it('allows the owner to log a session', async () => {
      await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/sessions/s_new'), session))
      await assertSucceeds(getDoc(doc(as('u_me'), 'users/u_me/sessions/s_new')))
    })
    it('denies another user logging a session for me', async () => {
      await assertFails(setDoc(doc(as('u_maya'), 'users/u_me/sessions/s_new'), session))
    })
    it('denies an invalid session, and editing a logged one', async () => {
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/sessions/s_big'), { ...session, seconds: 99999 }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/sessions/s_bad'), { ...session, seconds: 1.5 }))
      // The collections played go with it, up to 20.
      await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/sessions/s_ci'), { ...session, circuits: ['ci_rio_warmup'] }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/sessions/s_ci2'), { ...session, circuits: 'ci_rio_warmup' }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/sessions/s_ci3'), { ...session, circuits: Array.from({ length: 21 }, (_, i) => `ci_${i}`) }))
      // Quick practice: the key tags chosen, up to ten.
      await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/sessions/s_qt'), { ...session, items: ['quick_u_me'], tags: ['frame', 'timing'] }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/sessions/s_qt2'), { ...session, tags: 'frame' }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/sessions/s_qt3'), { ...session, tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }))
      await assertFails(updateDoc(doc(as('u_me'), 'users/u_me/sessions/s0'), { seconds: 21600 }))
    })
    it('no longer lets a client write a smart session, but old ones still read', async () => {
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/sessions/s_smart'), { ...session, kind: 'smart' }))
      await assertSucceeds(getDoc(doc(as('u_me'), 'users/u_me/sessions/s1')))
    })
    it('drill ratings: yours alone, easy, right or hard, and replaceable', async () => {
      const path = 'users/u_me/assessments/it_rio_anchor'
      const rating = { rating: 'right', at: NOW }
      await assertSucceeds(setDoc(doc(as('u_me'), path), rating))
      await assertSucceeds(setDoc(doc(as('u_me'), path), { ...rating, rating: 'easy' }))
      await assertSucceeds(getDoc(doc(as('u_me'), path)))
      await assertSucceeds(getDocs(collection(as('u_me'), 'users/u_me/assessments')))
      await assertFails(getDoc(doc(as('u_maya'), path)))
      await assertFails(setDoc(doc(as('u_maya'), path), rating))
      await assertFails(setDoc(doc(as('u_me'), path), { ...rating, rating: 'meh' }))
      await assertFails(setDoc(doc(as('u_me'), path), { ...rating, at: 'yesterday' }))
      await assertFails(setDoc(doc(as('u_me'), path), { ...rating, note: 'extra' }))
      await assertSucceeds(deleteDoc(doc(as('u_me'), path)))
    })
    it('drill ratings carry their schedule and history; the newest entry is the rating given', async () => {
      const path = 'users/u_me/assessments/it_rio_anchor'
      const full = srs.withRating({ rating: 'hard', at: '2026-12-10T18:00:00.000Z' }, { rating: 'right', at: NOW })
      await assertSucceeds(setDoc(doc(as('u_me'), path), full))
      await assertFails(setDoc(doc(as('u_me'), path), { ...full, rating: 'easy' }))
      await assertFails(setDoc(doc(as('u_me'), path), { ...full, ease: 9 }))
      await assertFails(setDoc(doc(as('u_me'), path), { ...full, history: [] }))
      await assertFails(setDoc(doc(as('u_me'), path), { ...full, history: [{ rating: 'meh', at: NOW }] }))
      await assertFails(setDoc(doc(as('u_me'), path), { ...full, history: Array.from({ length: 51 }, () => ({ rating: 'right', at: NOW })) }))
    })
    it('every rating saves, first time or after a history, and re-rating the same session', async () => {
      const path = 'users/u_me/assessments/it_rio_anchor'
      let prev: srs.Rated & { history?: srs.Rated[] } | null = null
      const at = (d: number) => new Date(Date.UTC(2026, 11, d, 18)).toISOString()
      for (const [i, rating] of (['hard', 'right', 'easy', 'right', 'hard', 'hard', 'right'] as const).entries()) {
        const next: ReturnType<typeof srs.withRating> = srs.withRating(prev, { rating, at: at(i + 1) })
        await assertSucceeds(setDoc(doc(as('u_me'), path), next))
        prev = next
      }
      for (const rating of ['hard', 'right', 'easy'] as const) {
        const again = srs.withRating(prev, { rating, at: at(7) })
        await assertSucceeds(setDoc(doc(as('u_me'), path), again))
      }
      for (const rating of ['hard', 'right', 'easy'] as const) {
        await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/assessments/it_new_' + rating), srs.withRating(null, { rating, at: NOW })))
      }
    })
    it('friends read your ratings only when you share your history; others never', async () => {
      // Maya shares hers (seed) and we're friends; Sam isn't her friend.
      const mine = 'users/u_me/assessments/it_rio_anchor'
      const hers = 'users/u_maya/assessments/it_maya_stretch'
      await assertSucceeds(getDoc(doc(as('u_me'), hers)))
      await assertSucceeds(getDocs(collection(as('u_me'), 'users/u_maya/assessments')))
      await assertFails(getDoc(doc(as('u_sam'), hers)))
      await assertFails(setDoc(doc(as('u_me'), hers), { rating: 'easy', at: NOW }))
      // Mine isn't shared until I turn it on, and I alone can.
      await assertFails(getDoc(doc(as('u_maya'), mine)))
      await assertFails(setDoc(doc(as('u_maya'), 'users/u_me/public/history'), { shared: true }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/public/history'), { shared: 'yes' }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/public/stats'), { days28: 99 }))
      await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/public/history'), { shared: true }))
      await assertSucceeds(getDoc(doc(as('u_maya'), mine)))
      await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/public/history'), { shared: false }))
      await assertFails(getDoc(doc(as('u_maya'), mine)))
    })
  })

  describe('drill notes', () => {
    it('yours alone, read and written; at most 100 of 280 characters; never a friend’s, even when you share your history', async () => {
      const path = 'users/u_me/drillNotes/it_rio_anchor'
      const one = drillNotes.withNote([], NOW, 'Rushed the 6')
      await assertSucceeds(setDoc(doc(as('u_me'), path), { notes: one }))
      await assertSucceeds(getDoc(doc(as('u_me'), path)))
      await assertSucceeds(setDoc(doc(as('u_me'), path), { notes: [] }))
      await assertFails(setDoc(doc(as('u_me'), path), { notes: [{ at: NOW, text: '' }] }))
      await assertFails(setDoc(doc(as('u_me'), path), { notes: [{ at: NOW, text: 'x'.repeat(281) }] }))
      await assertFails(setDoc(doc(as('u_me'), path), { notes: [{ at: 'yesterday', text: 'hi' }] }))
      await assertFails(setDoc(doc(as('u_me'), path), { notes: [{ at: NOW, text: 'hi', rating: 'hard' }] }))
      await assertFails(setDoc(doc(as('u_me'), path), { notes: one, extra: 1 }))
      await assertFails(setDoc(doc(as('u_me'), path), { notes: Array.from({ length: 101 }, () => ({ at: NOW, text: 'x' })) }))
      await assertFails(setDoc(doc(as('u_maya'), path), { notes: one }))
      await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/public/history'), { shared: true }))
      await assertFails(getDoc(doc(as('u_maya'), path)))
      await assertFails(getDoc(doc(as('u_maya'), 'users/u_me/drillNotes/it_wren_walk')))
    })
  })

  describe('the Local board', () => {
    it('your location: a 4-character cell, yours alone to read and write', async () => {
      const path = 'locations/u_me'
      const loc = { geohash4: 'dqcj', label: 'Your area', setAt: NOW }
      await assertSucceeds(setDoc(doc(as('u_me'), path), loc))
      await assertSucceeds(getDoc(doc(as('u_me'), path)))
      await assertFails(getDoc(doc(as('u_maya'), path)))
      await assertFails(setDoc(doc(as('u_maya'), path), loc))
      await assertFails(setDoc(doc(as('u_me'), path), { ...loc, geohash4: 'dqcjv8' }))
      await assertFails(setDoc(doc(as('u_me'), path), { ...loc, lat: 38.9 }))
      await assertFails(setDoc(doc(as('u_me'), path), { ...loc, label: '' }))
      await assertSucceeds(deleteDoc(doc(as('u_me'), path)))
    })
    it('a local board is read only by the person it is for', async () => {
      await assertSucceeds(getDoc(doc(as('u_me'), 'leaderboards/local-u_me')))
      await assertFails(getDoc(doc(as('u_maya'), 'leaderboards/local-u_me')))
      await assertFails(getDoc(doc(anon(), 'leaderboards/local-u_me')))
      await assertSucceeds(getDoc(doc(as('u_maya'), 'leaderboards/global')))
      await assertFails(setDoc(doc(as('u_me'), 'leaderboards/local-u_me'), { scope: 'local-u_me', rows: [], updatedAt: NOW }))
    })
  })

  // ---------- items and circuits ----------

  describe('items', () => {
    it('a private drill is only yours: not even friends read it', async () => {
      await assertSucceeds(getDoc(doc(as('u_me'), 'items/it_me_frame')))
      await assertFails(getDoc(doc(as('u_maya'), 'items/it_me_frame')))
      await assertFails(getDoc(doc(as('u_omar'), 'items/it_me_frame')))
      // From before there were only the two: 'friends' means private now.
      await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore() as unknown as Firestore, 'items/it_old'), newItem('u_me', { visibility: 'friends' })))
      await assertFails(getDoc(doc(as('u_maya'), 'items/it_old')))
    })
    it('a drill made public is read by anyone signed in, friend or not', async () => {
      await assertSucceeds(updateDoc(doc(as('u_me'), 'items/it_me_frame'), { visibility: 'public', inStudio: true }))
      await assertSucceeds(getDoc(doc(as('u_omar'), 'items/it_me_frame')))
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_p'), newItem('u_me', { visibility: 'private' })))
      // Your Quick practice drill: not there yet (reading it is refused, so the app takes it as missing), then made, then updated.
      await assertFails(getDoc(doc(as('u_me'), 'items/quick_u_me')))
      const quick = newItem('u_me', { visibility: 'private', title: 'Quick practice', tags: ['frame'] })
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/quick_u_me'), quick))
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/quick_u_me'), { ...quick, tags: ['frame', 'style'] }))
      await assertFails(setDoc(doc(as('u_rio'), 'items/quick_u_me'), newItem('u_rio', { visibility: 'private' })))
    })
    it('a library entry may be starred (true), and only that', async () => {
      const entry = { kind: 'item', id: 'it_rio_anchor', tags: [], savedAt: SEED.now }
      await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/library/it_rio_anchor'), { ...entry, starred: true }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/library/it_rio_anchor'), { ...entry, starred: false }))
      await assertFails(setDoc(doc(as('u_me'), 'users/u_me/library/it_rio_anchor'), { ...entry, starred: 'yes' }))
      await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/library/it_rio_anchor'), entry))
    })
    it('in Discover only when public, and only as true or false', async () => {
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_d1'), newItem('u_me', { visibility: 'public', discover: true })))
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_d2'), newItem('u_me', { visibility: 'private', discover: false })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_d3'), newItem('u_me', { visibility: 'private', discover: true })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_d4'), newItem('u_me', { visibility: 'public', discover: 'yes' as unknown as boolean })))
      await assertSucceeds(setDoc(doc(as('u_me'), 'circuits/ci_d1'), { ...newCircuit('u_me'), published: true, visibility: 'public', discover: true }))
      await assertFails(setDoc(doc(as('u_me'), 'circuits/ci_d2'), { ...newCircuit('u_me'), discover: true }))
    })
    it('a public drill or collection may carry its owner’s real name, and only that', async () => {
      const name = SEED.users.u_me.displayName
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_n1'), newItem('u_me', { visibility: 'public', ownerName: name })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_n2'), newItem('u_me', { visibility: 'public', ownerName: 'Maya' })))
      // Only on something public.
      await assertFails(setDoc(doc(as('u_me'), 'items/it_n3'), newItem('u_me', { visibility: 'private', ownerName: name })))
      await assertSucceeds(setDoc(doc(as('u_me'), 'circuits/ci_n1'), { ...newCircuit('u_me'), published: true, visibility: 'public', ownerName: name }))
      await assertFails(setDoc(doc(as('u_me'), 'circuits/ci_n2'), { ...newCircuit('u_me'), published: true, visibility: 'public', ownerName: 'Coach Rio' }))
    })
    it('lets anyone signed in read a public item', async () => {
      await assertSucceeds(getDoc(doc(as('u_omar'), 'items/it_rio_anchor')))
      await assertSucceeds(getDoc(doc(as('u_omar'), 'items/it_bop_warmup')))
    })
    it('denies a signed-out user even public items', async () => {
      await assertFails(getDoc(doc(anon(), 'items/it_rio_anchor')))
    })
    it('others list only someone\'s public drills; the owner lists all of theirs', async () => {
      const items = (db: Firestore, uid: string, ...more: ReturnType<typeof where>[]) =>
        getDocs(query(collection(db, 'items'), where('owner.kind', '==', 'user'), where('owner.id', '==', uid), ...more))
      await assertFails(items(as('u_maya'), 'u_me'))
      expect((await assertSucceeds(items(as('u_maya'), 'u_me', where('visibility', '==', 'public')))).size).toBe(0)
      expect((await assertSucceeds(items(as('u_me'), 'u_me'))).size).toBeGreaterThan(0)
      expect((await assertSucceeds(items(as('u_omar'), 'u_maya', where('visibility', '==', 'public')))).size).toBe(2)
    })
    it('allows the owner to create, update and delete their own item', async () => {
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_new'), newItem('u_me')))
      await assertSucceeds(updateDoc(doc(as('u_me'), 'items/it_new'), { title: 'Renamed', visibility: 'public' }))
      await assertSucceeds(deleteDoc(doc(as('u_me'), 'items/it_new')))
    })
    it('denies creating an item owned by someone else, or by an event', async () => {
      await assertFails(setDoc(doc(as('u_me'), 'items/it_new'), newItem('u_maya')))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_new'), newItem('u_me', { owner: { kind: 'event', id: 'u_me' } })))
    })
    it('denies editing or deleting someone else\'s item', async () => {
      await assertFails(updateDoc(doc(as('u_me'), 'items/it_maya_bop'), { title: 'Mine now' }))
      await assertFails(deleteDoc(doc(as('u_me'), 'items/it_maya_bop')))
    })
    it('denies taking over an item by changing its owner', async () => {
      await assertFails(updateDoc(doc(as('u_me'), 'items/it_me_frame'), { owner: { kind: 'user', id: 'u_maya' } }))
    })
    it('allows drills only: no new videos, songs, playlists or notes', async () => {
      for (const type of ['video', 'song', 'playlist', 'note'] as const) {
        await assertFails(setDoc(doc(as('u_me'), `items/it_${type}`), newItem('u_me', { type })))
      }
      // A playlist, with its link: yes. Without one (above): no.
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_pl'), newItem('u_me', { type: 'playlist', url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M' })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_pl2'), newItem('u_me', { type: 'playlist', url: 'http://example.com/list' })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_v'), newItem('u_me', { type: 'video', url: 'https://youtu.be/x', provider: 'youtube' })))
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_d1'), newItem('u_me')))
      // A song to practice it to: a Spotify track, album or playlist, nothing else.
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_s1'), newItem('u_me', { song: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC' })))
      // An objective: up to 300 characters of text.
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_o1'), newItem('u_me', { objective: 'x'.repeat(300) })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_o2'), newItem('u_me', { objective: 'x'.repeat(301) })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_o3'), newItem('u_me', { objective: 7 as unknown as string })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_s2'), newItem('u_me', { song: 'https://evil.example/track/4uLU6hMCjMI75M1A2tKUQC' })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_s3'), newItem('u_me', { song: 42 as unknown as string })))
      await assertFails(updateDoc(doc(as('u_me'), 'items/it_d1'), { type: 'note' }))
    })
    it('a drill carries a link: any https web link, from a site the app knows or any page', async () => {
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_yt'), newItem('u_me', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', provider: 'youtube' })))
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_sh'), newItem('u_me', { url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ', provider: 'youtube' })))
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_ig'), newItem('u_me', { url: 'https://www.instagram.com/reel/Cabc123/', provider: 'instagram' })))
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_dr'), newItem('u_me', { url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view', provider: 'drive' })))
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_ph'), newItem('u_me', { url: 'https://photos.app.goo.gl/AbCdEf123', provider: 'photos' })))
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_fi'), newItem('u_me', { url: 'https://cdn.example.org/a/whip.mp4?x=1', provider: 'file' })))
      await assertSucceeds(setDoc(doc(as('u_me'), 'items/it_wb'), newItem('u_me', { url: 'https://wcs.example.com/notes#anchors', provider: 'web' })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_x1'), newItem('u_me', { url: 'javascript:alert(1)', provider: 'web' })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_x4'), newItem('u_me', { url: 'https://localhost/a', provider: 'web' })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_x5'), newItem('u_me', { url: 'https://example.com/a b', provider: 'web' })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_x6'), newItem('u_me', { url: 'https://example.com/a', provider: 'myspace' as never })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_x2'), newItem('u_me', { url: 'http://www.youtube.com/watch?v=dQw4w9WgXcQ', provider: 'youtube' })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_x3'), newItem('u_me', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', provider: 'spotify' })))
    })
    it('denies an invalid item', async () => {
      await assertFails(setDoc(doc(as('u_me'), 'items/it_a'), { ...newItem('u_me'), likes: 3 }))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_b'), newItem('u_me', { type: 'podcast' as never })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_c'), newItem('u_me', { url: 'ftp://example.com/x' }))) // not an https web link
      await assertFails(setDoc(doc(as('u_me'), 'items/it_d'), newItem('u_me', { title: 'x'.repeat(101) })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_e'), newItem('u_me', { tags: Array(11).fill('t') })))
      await assertFails(setDoc(doc(as('u_me'), 'items/it_f'), newItem('u_me', { visibility: 'everyone' as never })))
    })
  })

  describe('circuits', () => {
    it('allows the owner to create, update and delete a collection', async () => {
      await assertSucceeds(setDoc(doc(as('u_me'), 'circuits/ci_new'), newCircuit('u_me')))
      await assertSucceeds(updateDoc(doc(as('u_me'), 'circuits/ci_new'), { published: true, visibility: 'public' }))
      await assertSucceeds(updateDoc(doc(as('u_me'), 'circuits/ci_new'), { published: false, visibility: 'private' }))
      await assertFails(updateDoc(doc(as('u_me'), 'circuits/ci_new'), { visibility: 'friends' }))
      await assertSucceeds(deleteDoc(doc(as('u_me'), 'circuits/ci_new')))
    })
    it('denies a collection owned by someone else, or invalid', async () => {
      await assertFails(setDoc(doc(as('u_me'), 'circuits/ci_new'), newCircuit('u_maya')))
      await assertFails(setDoc(doc(as('u_me'), 'circuits/ci_new'), { ...newCircuit('u_me'), extra: 1 }))
      await assertFails(setDoc(doc(as('u_me'), 'circuits/ci_new'), newCircuit('u_me', { steps: [] })))
      await assertFails(updateDoc(doc(as('u_maya'), 'circuits/ci_rio_warmup'), { name: 'Mine' }))
    })
    it('anyone signed in reads a public collection; a private one is only yours', async () => {
      await assertSucceeds(getDoc(doc(as('u_omar'), 'circuits/ci_rio_warmup')))
      await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore() as unknown as Firestore
        await setDoc(doc(db, 'circuits/ci_maya_draft'), newCircuit('u_maya'))
        // From before: published to friends, with no visibility. That's private now.
        await setDoc(doc(db, 'circuits/ci_maya_old'), newCircuit('u_maya', { published: true }))
      })
      await assertFails(getDoc(doc(as('u_me'), 'circuits/ci_maya_draft')))
      await assertFails(getDoc(doc(as('u_me'), 'circuits/ci_maya_old')))
      await assertSucceeds(getDoc(doc(as('u_maya'), 'circuits/ci_maya_draft')))
    })
    it('denies signed-out users', async () => {
      await assertFails(getDoc(doc(anon(), 'circuits/ci_rio_warmup')))
    })
  })

  // ---------- shared, read-only data ----------

  describe('reads for anyone signed in', () => {
    it('allows events, leaderboards and public stats', async () => {
      await assertSucceeds(getDoc(doc(as('u_omar'), 'events/ev_bop')))
      await assertSucceeds(getDocs(query(collection(as('u_omar'), 'events'), where('code', '==', 'BOPNIGHT'))))
      await assertSucceeds(getDoc(doc(as('u_omar'), 'leaderboards/global')))
      await assertSucceeds(getDoc(doc(as('u_omar'), 'users/u_maya/public/stats')))
    })
    it('lets each side read their friendship, and lists only their own', async () => {
      await assertSucceeds(getDoc(doc(as('u_me'), 'friendships/u_maya_u_me')))
      await assertSucceeds(getDoc(doc(as('u_maya'), 'friendships/u_maya_u_me')))
      await assertFails(getDoc(doc(as('u_omar'), 'friendships/u_maya_u_me')))
      await assertSucceeds(getDocs(query(collection(as('u_me'), 'friendships'), where('a', '==', 'u_me'))))
      await assertFails(getDocs(collection(as('u_me'), 'friendships')))
    })
    it('lets the owner read their reminder state, places, days and blocks, and no one else', async () => {
      for (const p of ['users/u_me/private/reminderState', 'users/u_me/places/ev_bop', `users/u_me/days/2026-12-14`]) {
        await assertSucceeds(getDoc(doc(as('u_me'), p)))
        await assertFails(getDoc(doc(as('u_maya'), p)))
      }
    })
    it('pokes are gone: no one reads them', async () => {
      await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore() as unknown as Firestore, 'pokes/pk_old'), { from: 'u_maya', to: 'u_me', createdAt: NOW }))
      await assertFails(getDoc(doc(as('u_me'), 'pokes/pk_old')))
      await assertFails(getDoc(doc(as('u_maya'), 'pokes/pk_old')))
    })
    it('denies reading nearby and reports from the client', async () => {
      await assertFails(getDoc(doc(as('u_priya'), 'nearby/u_priya')))
      await assertFails(getDocs(collection(as('u_me'), 'reports')))
    })
    it('lets you and your friends get your check-in, and no one list a night', async () => {
      const p = 'checkins/ev_bop_2026-12-10/people/u_maya'
      await assertSucceeds(getDoc(doc(as('u_maya'), p)))
      await assertSucceeds(getDoc(doc(as('u_me'), p)))
      await assertFails(getDoc(doc(as('u_omar'), p)))
      await assertFails(getDoc(doc(anon(), p)))
      await assertFails(getDocs(collection(as('u_me'), 'checkins/ev_bop_2026-12-10/people')))
    })
  })

  // ---------- api-only and jobs-only collections ----------

  describe('client writes to api-only and jobs-only data are denied', () => {
    const cases: [string, string, Record<string, unknown>][] = [
      ['friendships', 'friendships/u_me_u_omar', { a: 'u_me', b: 'u_omar', via: 'qr', createdAt: NOW }],
      ['handles', 'handles/taken_by_me', { uid: 'u_me' }],
      ['public/stats', 'users/u_me/public/stats', { days28: 28, minutes28: 9999, updatedAt: NOW }],
      ['reminderState', 'users/u_me/private/reminderState', { gapDays: 1, nextAt: null, stopped: true, lastOpenAt: null, lastSentAt: null }],
      ['leaderboards', 'leaderboards/global', { scope: 'global', rows: [], updatedAt: NOW }],
      ['days', 'users/u_me/days/2026-12-14', { seconds: 1200, rawSeconds: 99999 }],
      ['checkins', 'checkins/ev_bop_2026-12-14/people/u_me', { status: 'here', expiresAt: NOW }],
      ['nearby', 'nearby/u_me', { geohash6: 'dqcjv8', expiresAt: NOW }],
      ['pokes', 'pokes/pk_new', { from: 'u_me', to: 'u_maya', createdAt: NOW }],
      ['reports', 'reports/rp_new', { from: 'u_me', targetKind: 'user', targetId: 'u_maya', reason: 'x', createdAt: NOW }],
      ['blocks', 'users/u_me/blocks/u_maya', { createdAt: NOW }],
      ['places', 'users/u_me/places/ev_sunday', { addedAt: NOW, via: 'qr' }],
      ['events', 'events/ev_mine', SEED.events.ev_bop],
    ]
    for (const [name, path, data] of cases) {
      it(`denies writing ${name}`, async () => {
        await assertFails(setDoc(doc(as('u_me'), path), data))
      })
    }
    it('denies deleting a friendship or a handle', async () => {
      await assertFails(deleteDoc(doc(as('u_me'), 'friendships/u_maya_u_me')))
      await assertFails(deleteDoc(doc(as('u_me'), 'handles/dani')))
    })
  })

  // ---------- signed out ----------

  describe('signed-out users', () => {
    it('are denied reading every seeded document', async () => {
      const db = anon()
      // Except share links, which are made for anyone to open.
      for (const d of seedDocs()) if (!d.path.startsWith('shares/')) await assertFails(getDoc(doc(db, d.path)))
    })
    it('are denied writing', async () => {
      await assertFails(setDoc(doc(anon(), 'users/u_new'), newUser('newbie')))
      await assertFails(setDoc(doc(anon(), 'items/it_x'), newItem('u_new')))
    })
  })

  describe('shares (link pages anyone can open)', () => {
    it('anyone gets one, signed out too; nobody lists them or writes them (the api does)', async () => {
      await assertSucceeds(getDoc(doc(anon(), 'shares/sh_maya_warmup')))
      await assertSucceeds(getDoc(doc(as('u_me'), 'shares/sh_maya_warmup')))
      await assertFails(getDocs(collection(anon(), 'shares')))
      await assertFails(getDocs(query(collection(as('u_maya'), 'shares'), where('owner', '==', 'u_maya'))))
      await assertFails(setDoc(doc(as('u_me'), 'shares/c-ci_me'), { ...SEED.shares.sh_maya_warmup, owner: 'u_me' }))
      await assertFails(updateDoc(doc(as('u_maya'), 'shares/sh_maya_warmup'), { title: 'x' }))
      await assertFails(deleteDoc(doc(as('u_maya'), 'shares/sh_maya_warmup')))
    })
  })
})
