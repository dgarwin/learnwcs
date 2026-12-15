// WS-ANALYTICS rules: the feedback prompt's state is the owner's, and once
// answered or dismissed it stays closed. The collector's ledger
// (private/analytics) is api-only.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const host = process.env.FIRESTORE_EMULATOR_HOST
let env: RulesTestEnvironment
const as = (uid: string): Firestore => env.authenticatedContext(uid).firestore() as unknown as Firestore
const AT = '2026-12-15T18:00:00.000Z'

describe.skipIf(!host)('firestore.rules: WS-ANALYTICS', () => {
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

  it('feedback: the owner counts sessions and reads it; nobody else can', async () => {
    const ref = (db: Firestore) => doc(db, 'users/u1/private/feedback')
    await assertSucceeds(setDoc(ref(as('u1')), { sessions: 1, last: AT }))
    await assertSucceeds(setDoc(ref(as('u1')), { sessions: 2, last: AT }))
    await assertSucceeds(getDoc(ref(as('u1'))))
    await assertFails(getDoc(ref(as('u2'))))
    await assertFails(setDoc(ref(as('u2')), { sessions: 3, last: AT }))
    await assertFails(getDoc(ref(env.unauthenticatedContext().firestore() as unknown as Firestore)))
    await assertFails(deleteDoc(ref(as('u1'))))
  })

  it('feedback: only the known fields, with the right types', async () => {
    const ref = doc(as('u1'), 'users/u1/private/feedback')
    await assertFails(setDoc(ref, { sessions: -1 }))
    await assertFails(setDoc(ref, { sessions: 1.5 }))
    await assertFails(setDoc(ref, { sessions: 1, last: 'yesterday' }))
    await assertFails(setDoc(ref, { sessions: 1, closed: 'maybe' }))
    await assertFails(setDoc(ref, { sessions: 1, note: 'free text goes to the collector, not here' }))
    await assertFails(setDoc(ref, { last: AT }))
    await assertSucceeds(setDoc(ref, { sessions: 3, last: AT, closed: 'answered', closedAt: AT }))
  })

  it('feedback: once answered or dismissed, it stays closed', async () => {
    const ref = doc(as('u1'), 'users/u1/private/feedback')
    await assertSucceeds(setDoc(ref, { sessions: 3, last: AT, closed: 'dismissed', closedAt: AT }))
    await assertFails(setDoc(ref, { sessions: 4, last: AT }))
    await assertFails(setDoc(ref, { sessions: 4, last: AT, closed: 'answered', closedAt: AT }))
    await assertFails(setDoc(ref, { sessions: 4, last: AT, closed: 'dismissed', closedAt: '2027-01-01T00:00:00.000Z' }))
    // Counting goes on; the prompt stays closed.
    await assertSucceeds(setDoc(ref, { sessions: 4, last: '2026-12-16T18:00:00.000Z', closed: 'dismissed', closedAt: AT }))
  })

  it('the collector ledger (private/analytics) is api-only', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'users/u1/private/analytics'), { sent: { account: AT } })
    })
    await assertFails(getDoc(doc(as('u1'), 'users/u1/private/analytics')))
    await assertFails(setDoc(doc(as('u1'), 'users/u1/private/analytics'), { sent: {} }))
  })
})
