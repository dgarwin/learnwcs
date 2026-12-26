// POST /me/starter (WS-TIDY): gives a new dancer the starter collections
// they picked at sign-up, and their drills (packages/shared starter.ts,
// STARTER_CATALOG). It runs once, after the profile is made. Those
// collections and drills are written from the code each time, as they are
// in git (the house coach owns them, written too if missing), so a change to
// starter.ts is what the next dancer gets. Then each goes into
// users/{uid}/library.
//
// The server decides what is added, so a client can't use this to collect
// anything else. users/{uid}/private/starter marks it done (the rules keep
// clients from reading or writing it), which makes the call idempotent: a
// second call adds nothing, and never brings back something the player
// removed. Entries the player already has
// (saved before this ran) keep their tags and dates.
import { Hono } from 'hono'
import { SEED, STARTER, STARTER_CATALOG, STARTER_OWNER, StarterReq, levelCircuits, starterCircuitIds, starterCircuits, starterItems, starterPick } from '@8bit/shared'
import type { LibraryDoc, StarterRes } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'

export const starterRoutes = new Hono<Env>().post('/me/starter', async (c) => {
  const { level, collections } = await body(c, StarterReq)
  if (collections?.some((id) => !STARTER_CATALOG.some((s) => s.id === id))) throw new HttpError('bad_request', 'not a starter collection')
  // Picked at sign-up; or, from an older app, the level's collection or all of them.
  const picked = collections ? starterPick(collections) : { items: [...STARTER.items], circuits: starterCircuitIds(level) }
  const circuitIdList = picked.circuits
  const itemIdList = picked.items
  const uid = c.get('uid')
  const { db, now } = c.var.deps
  const userRef = db.doc(`users/${uid}`)
  const marker = db.doc(`users/${uid}/private/starter`)
  const itemRefs = itemIdList.map((id) => db.doc(`items/${id}`))
  const circuitRefs = circuitIdList.map((id) => db.doc(`circuits/${id}`))
  const libRef = (id: string) => db.doc(`users/${uid}/library/${id}`)

  const house = SEED.users[STARTER_OWNER]
  const ownerRef = db.doc(`users/${STARTER_OWNER}`)
  const ownerHandleRef = db.doc(`handles/${house.handle}`)

  const res = await db.runTransaction(async (tx): Promise<StarterRes> => {
    const [user, mark] = await Promise.all([tx.get(userRef), tx.get(marker)])
    if (!user.exists) throw new HttpError('bad_request', 'make your dancer first')
    if (mark.exists) return { added: false, items: 0, circuits: 0 }
    const itemIds = [...itemIdList]
    const circuitIds = [...circuitIdList]
    const ids = [...itemIds, ...circuitIds]
    if (ids.length === 0) {
      tx.create(marker, { addedAt: now().toISOString(), items: 0, circuits: 0 })
      return { added: false, items: 0, circuits: 0 }
    }
    const [owner, ownerHandle, libs] = await Promise.all([
      tx.get(ownerRef),
      tx.get(ownerHandleRef),
      tx.getAll(...ids.map(libRef)),
    ])
    // The house content, written once on a project that doesn't have it yet.
    if (!owner.exists) {
      tx.create(ownerRef, house)
      if (!ownerHandle.exists) tx.create(ownerHandleRef, { uid: STARTER_OWNER })
    }
    // As they are in git: written whole, whatever an older version left.
    const docs = starterItems()
    for (const ref of itemRefs) tx.set(ref, docs[ref.id])
    const cdocs = { ...starterCircuits(), ...levelCircuits() }
    for (const ref of circuitRefs) tx.set(ref, cdocs[ref.id])
    const at = now().toISOString()
    const haveLib = new Set(libs.filter((s) => s.exists).map((s) => s.id))
    for (const [kind, list] of [['item', itemIds], ['circuit', circuitIds]] as const) {
      for (const id of list) {
        if (haveLib.has(id)) continue
        const entry: LibraryDoc = { kind, id, tags: [], savedAt: at }
        tx.create(libRef(id), entry)
      }
    }
    tx.create(marker, { addedAt: at, items: itemIds.length, circuits: circuitIds.length })
    return { added: true, items: itemIds.length, circuits: circuitIds.length }
  })
  return c.json(res)
})
