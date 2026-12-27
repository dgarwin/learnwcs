// POST /me/starter (WS-TIDY): gives a new dancer the tutorial collection and
// the starter drills they picked at sign-up (packages/shared starter.ts,
// STARTER_DRILLS), or, from an older app, the older starter collections it
// asks for. It runs once, after the profile is made. Those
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
import { SEED, STARTER_DRILLS, STARTER_OWNER, StarterReq, allStarterCircuits, starterCircuitIds, starterItems, starterPick } from '@8bit/shared'
import type { LibraryDoc, StarterRes } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'

export const starterRoutes = new Hono<Env>().post('/me/starter', async (c) => {
  const { level, collections, drills } = await body(c, StarterReq)
  const all = allStarterCircuits()
  if (collections?.some((id) => !all[id])) throw new HttpError('bad_request', 'not a starter collection')
  if (drills?.some((id) => !STARTER_DRILLS.some((d) => d.id === id))) throw new HttpError('bad_request', 'not a starter drill')
  // Drills picked at sign-up; or, from an older app, the collections it picked, or the level's, or all of them.
  const picked = drills ? starterPick(collections ?? [], drills) : starterPick(collections ?? starterCircuitIds(level))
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
    const cdocs = allStarterCircuits()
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
