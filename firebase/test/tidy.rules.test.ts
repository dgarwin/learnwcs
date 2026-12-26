// WS-TIDY rules: the starter circuits (ci_starter_*, a coach's, published)
// are readable and keepable by anyone signed in; other coach circuits keep the
// friends rule; a player can't open up their own circuit by naming it like a
// starter; the starter marker is api-only. SEED: u_omar is friends with no
// one; Coach Wren (u_wren) owns the starter circuits.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { seedDocs } from '../../scripts/seed/paths.ts'

const host = process.env.FIRESTORE_EMULATOR_HOST
const NOW = '2026-12-14T18:00:00.000Z'
let env: RulesTestEnvironment
const as = (uid: string): Firestore => env.authenticatedContext(uid).firestore() as unknown as Firestore
const lib = (id: string) => ({ kind: 'circuit', id, tags: [], savedAt: NOW })

describe.skipIf(!host)('firestore.rules: WS-TIDY', () => {
  beforeAll(async () => {
    const [h, port] = host!.split(':')
    env = await initializeTestEnvironment({
      projectId: 'demo-8bitwcs-tidy',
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
      await Promise.all(seedDocs().map((d) => setDoc(doc(db, d.path), d.data)))
      // Omar names his own published circuit like a starter one.
      await setDoc(doc(db, 'circuits/ci_starter_omar'), {
        owner: { kind: 'user', id: 'u_omar' }, name: 'Mine', steps: [{ itemId: 'it_rio_anchor', seconds: 60 }],
        published: true, totalSec: 60, createdAt: NOW,
      })
      await setDoc(doc(db, 'users/u_omar/private/starter'), { addedAt: NOW, items: 10, circuits: 6 })
    })
  })

  it('anyone signed in reads a starter collection and keeps it in their library', async () => {
    await assertSucceeds(getDoc(doc(as('u_omar'), 'circuits/ci_starter_p1')))
    await assertSucceeds(getDoc(doc(as('u_omar'), 'circuits/ci_starter_p3')))
    await assertSucceeds(setDoc(doc(as('u_omar'), 'users/u_omar/library/ci_starter_p1'), lib('ci_starter_p1')))
    // Tags can change later (the library's # editor saves the entry again).
    await assertSucceeds(setDoc(doc(as('u_omar'), 'users/u_omar/library/ci_starter_p1'), { ...lib('ci_starter_p1'), tags: ['warmup'] }))
  })
  it('not signed out, not into someone else’s library, not with extra fields', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore() as unknown as Firestore, 'circuits/ci_starter_p1')))
    await assertFails(setDoc(doc(as('u_omar'), 'users/u_jun/library/ci_starter_p1'), lib('ci_starter_p1')))
    await assertFails(setDoc(doc(as('u_omar'), 'users/u_omar/library/ci_starter_p1'), { ...lib('ci_starter_p1'), extra: 1 }))
    await assertFails(setDoc(doc(as('u_omar'), 'users/u_omar/library/ci_starter_p1'), { ...lib('ci_starter_p2') }))
  })
  it('other coach collections follow public or private like anyone’s', async () => {
    await assertSucceeds(getDoc(doc(as('u_omar'), 'circuits/ci_rio_warmup')))
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore() as unknown as Firestore, 'circuits/ci_rio_warmup'), { visibility: 'private', published: false }))
    await assertFails(getDoc(doc(as('u_omar'), 'circuits/ci_rio_warmup')))
  })
  it('a player’s collection named like a starter one stays private', async () => {
    await assertFails(getDoc(doc(as('u_jun'), 'circuits/ci_starter_omar')))
    await assertFails(setDoc(doc(as('u_jun'), 'users/u_jun/library/ci_starter_omar'), lib('ci_starter_omar')))
  })
  it('the starter marker is the api’s: clients can’t read or write it', async () => {
    await assertFails(getDoc(doc(as('u_omar'), 'users/u_omar/private/starter')))
    await assertFails(setDoc(doc(as('u_omar'), 'users/u_omar/private/starter'), { addedAt: NOW }))
    await assertFails(setDoc(doc(as('u_jun'), 'users/u_jun/private/starter'), { addedAt: NOW }))
  })
})
