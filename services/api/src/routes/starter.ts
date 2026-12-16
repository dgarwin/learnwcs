// POST /me/starter (WS-TIDY): gives a new player who wants to learn West
// Coast Swing the starter drills and circuits (packages/shared starter.ts).
// It runs once, after the profile is made. A project that doesn't have the
// starter content yet (a fresh production) gets it written first, with its
// owner, the house coach. Then each starter item and circuit goes into
// users/{uid}/library, and each starter item gets a fresh smart-drill state
// (sm2.newDrillState) in users/{uid}/drills, so they come back on their own.
//
// The server decides what is added, so a client can't use this to collect
// anything else. users/{uid}/private/starter marks it done (the rules keep
// clients from reading or writing it), which makes the call idempotent: a
// second call adds nothing, and never resets drills already practised or
// brings back something the player removed. Entries the player already has
// (saved before this ran) keep their tags and dates.
import { Hono } from 'hono'
import { SEED, STARTER, STARTER_OWNER, StarterReq, levelCircuits, sm2, starterCircuitIds, starterCircuits, starterItems } from '@8bit/shared'
import type { LibraryDoc, StarterRes } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'

export const starterRoutes = new Hono<Env>().post('/me/starter', async (c) => {
  const { level } = await body(c, StarterReq)
  const circuitIdList = starterCircuitIds(level)
  const uid = c.get('uid')
  const { db, now } = c.var.deps
  const userRef = db.doc(`users/${uid}`)
  const marker = db.doc(`users/${uid}/private/starter`)
  const itemRefs = STARTER.items.map((id) => db.doc(`items/${id}`))
  const circuitRefs = circuitIdList.map((id) => db.doc(`circuits/${id}`))
  const libRef = (id: string) => db.doc(`users/${uid}/library/${id}`)
  const drillRef = (id: string) => db.doc(`users/${uid}/drills/${id}`)

  const house = SEED.users[STARTER_OWNER]
  const ownerRef = db.doc(`users/${STARTER_OWNER}`)
  const ownerHandleRef = db.doc(`handles/${house.handle}`)

  const res = await db.runTransaction(async (tx): Promise<StarterRes> => {
    const [user, mark] = await Promise.all([tx.get(userRef), tx.get(marker)])
    if (!user.exists) throw new HttpError('bad_request', 'make your dancer first')
    if (mark.exists) return { added: false, items: 0, circuits: 0 }
    const itemIds = [...STARTER.items]
    const circuitIds = [...circuitIdList]
    const ids = [...itemIds, ...circuitIds]
    const [items, circuits, owner, ownerHandle, libs, drills] = await Promise.all([
      tx.getAll(...itemRefs),
      tx.getAll(...circuitRefs),
      tx.get(ownerRef),
      tx.get(ownerHandleRef),
      tx.getAll(...ids.map(libRef)),
      tx.getAll(...itemIds.map(drillRef)),
    ])
    // The house content, written once on a project that doesn't have it yet.
    if (!owner.exists) {
      tx.create(ownerRef, house)
      if (!ownerHandle.exists) tx.create(ownerHandleRef, { uid: STARTER_OWNER })
    }
    const docs = starterItems()
    for (const s of items) if (!s.exists) tx.create(s.ref, docs[s.id])
    const cdocs = { ...starterCircuits(), ...levelCircuits() }
    for (const s of circuits) if (!s.exists) tx.create(s.ref, cdocs[s.id])
    const at = now().toISOString()
    const haveLib = new Set(libs.filter((s) => s.exists).map((s) => s.id))
    const haveDrill = new Set(drills.filter((s) => s.exists).map((s) => s.id))
    for (const [kind, list] of [['item', itemIds], ['circuit', circuitIds]] as const) {
      for (const id of list) {
        if (haveLib.has(id)) continue
        const entry: LibraryDoc = { kind, id, tags: [], savedAt: at }
        tx.create(libRef(id), entry)
      }
    }
    for (const id of itemIds) if (!haveDrill.has(id)) tx.create(drillRef(id), sm2.newDrillState(now()))
    tx.create(marker, { addedAt: at, items: itemIds.length, circuits: circuitIds.length })
    return { added: true, items: itemIds.length, circuits: circuitIds.length }
  })
  return c.json(res)
})
