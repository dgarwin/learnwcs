// WS-REMIND rules: the owner saves reminder settings; reminderState stays
// jobs-only; presence (the "app opened" signal) takes only the server time,
// at most once every 50 minutes.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { Timestamp, doc, getDoc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { SEED } from '@8bit/shared'

const host = process.env.FIRESTORE_EMULATOR_HOST
let env: RulesTestEnvironment
const as = (uid: string): Firestore => env.authenticatedContext(uid).firestore() as unknown as Firestore

describe.skipIf(!host)('firestore.rules: WS-REMIND', () => {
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
  })

  it('the owner saves reminder settings: push, days, time and zone', async () => {
    const db = as('u1')
    const s = { ...SEED.settings.u_me, reminders: { push: true, days: ['tue', 'fri'], time: '07:15', tz: 'Asia/Tokyo' } }
    await assertSucceeds(setDoc(doc(db, 'users/u1/private/settings'), s))
    await assertSucceeds(getDoc(doc(db, 'users/u1/private/settings')))
    await assertFails(setDoc(doc(db, 'users/u1/private/settings'), { ...s, reminders: { ...s.reminders, time: '25:00' } }))
    await assertFails(setDoc(doc(db, 'users/u1/private/settings'), { ...s, reminders: { ...s.reminders, days: ['funday'] } }))
    await assertFails(setDoc(doc(as('u2'), 'users/u1/private/settings'), s))
    await assertFails(getDoc(doc(as('u2'), 'users/u1/private/settings')))
  })

  it('reminderState: the owner reads it, nobody writes it', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'users/u1/private/reminderState'), SEED.reminderState.u_me)
    })
    await assertSucceeds(getDoc(doc(as('u1'), 'users/u1/private/reminderState')))
    await assertFails(getDoc(doc(as('u2'), 'users/u1/private/reminderState')))
    await assertFails(setDoc(doc(as('u1'), 'users/u1/private/reminderState'), { ...SEED.reminderState.u_me, stopped: true }))
  })

  it('presence: only the owner, only the server time, at most every 50 minutes', async () => {
    const ref = (db: Firestore) => doc(db, 'users/u1/private/presence')
    await assertFails(setDoc(ref(as('u2')), { openedAt: serverTimestamp() }))
    await assertFails(setDoc(ref(as('u1')), { openedAt: Timestamp.fromMillis(Date.now()) }))
    await assertFails(setDoc(ref(as('u1')), { openedAt: serverTimestamp(), extra: 1 }))
    await assertSucceeds(setDoc(ref(as('u1')), { openedAt: serverTimestamp() }))
    // Too soon after the last one.
    await assertFails(setDoc(ref(as('u1')), { openedAt: serverTimestamp() }))
    // An hour later it's fine.
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(ref(ctx.firestore() as unknown as Firestore), { openedAt: Timestamp.fromMillis(Date.now() - 3600_000) })
    })
    await assertSucceeds(setDoc(ref(as('u1')), { openedAt: serverTimestamp() }))
    await assertSucceeds(getDoc(ref(as('u1'))))
    await assertFails(getDoc(ref(as('u2'))))
  })
})
