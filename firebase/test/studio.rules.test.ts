// WS-STUDIO rules: studios, content and saving to a library. Runs against the
// Firestore emulator with the SEED world (u_me and u_maya are friends; u_omar
// is friends with no one; u_rio is a friend of u_me, not of u_omar).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDocs, query, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED } from '@8bit/shared'
import { seedDocs } from '../../scripts/seed/paths.ts'

const host = process.env.FIRESTORE_EMULATOR_HOST
const NOW = '2026-12-14T18:00:00.000Z'
let env: RulesTestEnvironment
const as = (uid: string): Firestore => env.authenticatedContext(uid).firestore() as unknown as Firestore
const lib = (kind: 'item' | 'circuit', id: string) => ({ kind, id, tags: [], savedAt: NOW })

describe.skipIf(!host)('firestore.rules: WS-STUDIO', () => {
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
      await Promise.all(seedDocs().map((d) => setDoc(doc(db, d.path), d.data)))
      await setDoc(doc(db, 'circuits/ci_maya_draft'), {
        owner: { kind: 'user', id: 'u_maya' }, name: 'Draft', steps: [{ itemId: 'it_maya_bop', seconds: 60 }],
        published: false, totalSec: 60, createdAt: NOW,
      })
    })
  })

  it('a friend saves a friends-only item; a non-friend cannot', async () => {
    await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/library/it_maya_stretch'), lib('item', 'it_maya_stretch')))
    await assertFails(setDoc(doc(as('u_omar'), 'users/u_omar/library/it_maya_stretch'), lib('item', 'it_maya_stretch')))
  })
  it('anyone signed in saves a public item; nobody saves a missing one', async () => {
    await assertSucceeds(setDoc(doc(as('u_omar'), 'users/u_omar/library/it_rio_anchor'), lib('item', 'it_rio_anchor')))
    await assertFails(setDoc(doc(as('u_me'), 'users/u_me/library/it_missing'), lib('item', 'it_missing')))
  })
  it('saves published collections of friends and my own drafts, not others’ drafts', async () => {
    await assertSucceeds(setDoc(doc(as('u_me'), 'users/u_me/library/ci_rio_warmup'), lib('circuit', 'ci_rio_warmup')))
    await assertFails(setDoc(doc(as('u_omar'), 'users/u_omar/library/ci_rio_warmup'), lib('circuit', 'ci_rio_warmup')))
    await assertFails(setDoc(doc(as('u_me'), 'users/u_me/library/ci_maya_draft'), lib('circuit', 'ci_maya_draft')))
    await assertSucceeds(setDoc(doc(as('u_maya'), 'users/u_maya/library/ci_maya_draft'), lib('circuit', 'ci_maya_draft')))
  })
  it('an entry can always be removed, even after its item is gone', async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore() as unknown as Firestore, 'items/it_maya_stretch')))
    await assertSucceeds(deleteDoc(doc(as('u_me'), 'users/u_me/library/it_maya_stretch')))
  })
  it('a studio lists an owner’s items: all for friends, public only for others', async () => {
    const q = (db: Firestore, ...more: ReturnType<typeof where>[]) =>
      getDocs(query(collection(db, 'items'), where('owner.kind', '==', 'user'), where('owner.id', '==', 'u_rio'), ...more))
    // Coach Rio's seeded items, starter drills included (SEED has them since WS-TIDY).
    const rios = Object.values(SEED.items).filter((i) => i.owner.kind === 'user' && i.owner.id === 'u_rio').length
    expect((await assertSucceeds(q(as('u_me')))).size).toBe(rios)
    await assertSucceeds(q(as('u_omar'), where('visibility', '==', 'public')))
    const ev = getDocs(query(collection(as('u_omar'), 'items'), where('owner.kind', '==', 'event'), where('owner.id', '==', 'ev_bop'), where('visibility', '==', 'public')))
    expect((await assertSucceeds(ev)).size).toBe(1)
  })
  it('the owner toggles "show in my studio"; nobody else can', async () => {
    await assertSucceeds(updateDoc(doc(as('u_me'), 'items/it_me_frame'), { inStudio: false }))
    await assertFails(updateDoc(doc(as('u_maya'), 'items/it_me_frame'), { inStudio: true }))
  })
  it('the owner edits their studio room, catchphrase and look', async () => {
    await assertSucceeds(updateDoc(doc(as('u_me'), 'users/u_me'), { studio: { room: 'rooftop' }, catchphrase: 'Triples all day', 'sprite.hairLong': true }))
    await assertFails(updateDoc(doc(as('u_me'), 'users/u_me'), { studio: { room: 'castle' } }))
    await assertFails(updateDoc(doc(as('u_maya'), 'users/u_me'), { catchphrase: 'hi' }))
  })
})
