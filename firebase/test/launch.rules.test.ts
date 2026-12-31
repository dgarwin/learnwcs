// WS-LAUNCH rules: the admin claim gates reports, blocks are owner-read and
// api-write, share ids and hidden content are api only, and invalid profiles
// are denied by validation (a plain false), never by an evaluation error.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED } from '@8bit/shared'
import type { UserDoc } from '@8bit/shared'

const host = process.env.FIRESTORE_EMULATOR_HOST
const NOW = '2026-12-14T18:00:00.000Z'
let env: RulesTestEnvironment

const as = (uid: string, claims: Record<string, unknown> = {}): Firestore =>
  env.authenticatedContext(uid, claims).firestore() as unknown as Firestore
const base = (handle: string): UserDoc => ({ ...SEED.users.u_me, handle, createdAt: NOW })

/** Denied, and denied as a plain false: no "evaluation error" anywhere in the answer. */
async function deniedByValidation(p: Promise<unknown>) {
  const err = (await assertFails(p)) as Error
  expect(err.message).not.toMatch(/evaluation error/i)
  expect(err.message).toMatch(/false for/)
}

describe.skipIf(!host)('WS-LAUNCH rules', () => {
  beforeAll(async () => {
    const [h, port] = host!.split(':')
    env = await initializeTestEnvironment({
      projectId: 'demo-8bitwcs',
      firestore: { host: h, port: Number(port), rules: readFileSync(fileURLToPath(new URL('../firestore.rules', import.meta.url)), 'utf8') },
    })
  })
  afterAll(async () => {
    await env?.cleanup()
  })
  beforeEach(async () => {
    await env.clearFirestore()
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as Firestore
      await setDoc(doc(db, 'handles/newbie'), { uid: 'u_new' })
      await setDoc(doc(db, 'handles/oldie'), { uid: 'u_old' })
      await setDoc(doc(db, 'users/u_old'), base('oldie'))
      await setDoc(doc(db, 'reports/r1'), { from: 'u_old', targetKind: 'user', targetId: 'u_x', reason: 'rude', createdAt: NOW })
      await setDoc(doc(db, 'reportsResolved/r0'), { from: 'u_old', targetKind: 'user', targetId: 'u_x', reason: 'rude', createdAt: NOW, action: 'dismiss' })
      await setDoc(doc(db, 'hiddenContent/it1'), { kind: 'item' })
      await setDoc(doc(db, 'smartPicks/p1'), { uid: 'u_old', mode: 'ask', ask: 'anchor', given: [] })
      await setDoc(doc(db, 'smartSkips/u_old'), { counts: { it1: 1 } })
      await setDoc(doc(db, 'shareIds/sbabc'), { uid: 'u_old', kind: 'board' })
      await setDoc(doc(db, 'users/u_old/blocks/u_x'), { createdAt: NOW })
      await setDoc(doc(db, 'users/u_old/private/share'), { board: 'sbabc' })
    })
  })

  describe('reports and moderation', () => {
    it('an admin (custom claim admin: true) reads reports, closed reports and hidden content', async () => {
      const admin = as('u_mod', { admin: true })
      await assertSucceeds(getDoc(doc(admin, 'reports/r1')))
      await assertSucceeds(getDocs(collection(admin, 'reports')))
      await assertSucceeds(getDoc(doc(admin, 'reportsResolved/r0')))
      await assertSucceeds(getDoc(doc(admin, 'hiddenContent/it1')))
    })
    it('anyone else is denied, including the reporter and a claim that is not exactly true', async () => {
      for (const db of [as('u_old'), as('u_x'), as('u_mod', { admin: 'true' }), as('u_mod', { admin: 1 }), env.unauthenticatedContext().firestore() as unknown as Firestore]) {
        await assertFails(getDoc(doc(db, 'reports/r1')))
        await assertFails(getDocs(collection(db, 'reports')))
        await assertFails(getDoc(doc(db, 'hiddenContent/it1')))
      }
    })
    it('nobody writes reports from a client, not even an admin', async () => {
      const r = { from: 'u_old', targetKind: 'user', targetId: 'u_x', reason: 'x', createdAt: NOW }
      await assertFails(setDoc(doc(as('u_old'), 'reports/r2'), r))
      await assertFails(setDoc(doc(as('u_mod', { admin: true }), 'reports/r2'), r))
      await assertFails(deleteDoc(doc(as('u_mod', { admin: true }), 'reports/r1')))
      await assertFails(setDoc(doc(as('u_mod', { admin: true }), 'reportsResolved/r1'), r))
    })
  })

  describe('Smart training records', () => {
    it('only an admin reads what was asked and given; nobody reads skip counts or writes either from a client', async () => {
      await assertSucceeds(getDoc(doc(as('u_mod', { admin: true }), 'smartPicks/p1')))
      for (const db of [as('u_old'), as('u_mod', { admin: true })]) {
        await assertFails(getDoc(doc(db, 'smartSkips/u_old')))
        await assertFails(setDoc(doc(db, 'smartSkips/u_old'), { counts: {} }))
        await assertFails(setDoc(doc(db, 'smartPicks/p2'), { uid: 'u_old' }))
      }
      await assertFails(getDoc(doc(as('u_old'), 'smartPicks/p1')))
    })
  })

  describe('blocks', () => {
    it('the owner reads their blocks; the blocked person and others cannot', async () => {
      await assertSucceeds(getDocs(collection(as('u_old'), 'users/u_old/blocks')))
      await assertFails(getDoc(doc(as('u_x'), 'users/u_old/blocks/u_x')))
      await assertFails(getDocs(collection(as('u_x'), 'users/u_old/blocks')))
    })
    it('nobody blocks or unblocks from a client (the api does)', async () => {
      await assertFails(setDoc(doc(as('u_old'), 'users/u_old/blocks/u_y'), { createdAt: NOW }))
      await assertFails(deleteDoc(doc(as('u_old'), 'users/u_old/blocks/u_x')))
    })
  })

  describe('share ids', () => {
    it('are api only: not readable, not even by their owner', async () => {
      await assertFails(getDoc(doc(as('u_old'), 'shareIds/sbabc')))
      await assertFails(getDoc(doc(as('u_old'), 'users/u_old/private/share')))
      await assertFails(setDoc(doc(as('u_old'), 'shareIds/sbmine'), { uid: 'u_old', kind: 'board' }))
    })
  })

  describe('validUser type guards', () => {
    const cases: Record<string, unknown> = {
      'a catchphrase over 40': { ...base('newbie'), catchphrase: 'x'.repeat(41) },
      'an unknown field': { ...base('newbie'), extra: 1 },
      'a number catchphrase': { ...base('newbie'), catchphrase: 5 },
      'a number name': { ...base('newbie'), displayName: 5 },
      'a string sprite': { ...base('newbie'), sprite: 'x' },
      'a string studio': { ...base('newbie'), studio: 'den' },
      'a number room': { ...base('newbie'), studio: { room: 3 } },
      'a number handle': { ...base('newbie'), handle: 5 },
      'a list role': { ...base('newbie'), role: ['lead'] },
      'a string coach': { ...base('newbie'), coach: 'yes' },
      'a missing role': (({ role: _r, ...r }) => r)(base('newbie')),
    }
    for (const [name, data] of Object.entries(cases)) {
      it(`create with ${name} is denied by validation`, async () => {
        await deniedByValidation(setDoc(doc(as('u_new'), 'users/u_new'), data as object))
      })
    }
    it('update with a wrong type is denied by validation', async () => {
      await deniedByValidation(setDoc(doc(as('u_old'), 'users/u_old'), { ...base('oldie'), catchphrase: 5 }))
      await deniedByValidation(setDoc(doc(as('u_old'), 'users/u_old'), { ...base('oldie'), sprite: { skin: 1 } }))
      await deniedByValidation(setDoc(doc(as('u_old'), 'users/u_old'), { ...base('oldie'), studio: null }))
    })
    // The handle checks read handles/{h}: the emulator's first pass over a
    // rule with get() reports an evaluation error before it fetches the
    // document, so these are checked as plain denials.
    it('an unclaimed handle, someone else’s handle, or a changed handle is denied', async () => {
      await assertFails(setDoc(doc(as('u_new'), 'users/u_new'), base('nobody_here')))
      await assertFails(setDoc(doc(as('u_new'), 'users/u_new'), base('oldie')))
      await assertFails(setDoc(doc(as('u_old'), 'users/u_old'), { ...base('oldie'), handle: 'newbie' }))
    })
    it('a valid profile still saves', async () => {
      await assertSucceeds(setDoc(doc(as('u_new'), 'users/u_new'), base('newbie')))
      await assertSucceeds(setDoc(doc(as('u_old'), 'users/u_old'), { ...base('oldie'), catchphrase: 'Still here' }))
    })
  })
})
