// POST /me/starter (WS-TIDY): gives a new player the starter drills and
// circuits (packages/shared starter.ts). It runs once, after the profile is
// made: each starter item and circuit that exists goes into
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
import { STARTER, StarterReq, sm2 } from '@8bit/shared'
import type { LibraryDoc, StarterRes } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'

export const starterRoutes = new Hono<Env>().post('/me/starter', async (c) => {
  await body(c, StarterReq)
  const uid = c.get('uid')
  const { db, now } = c.var.deps
  const userRef = db.doc(`users/${uid}`)
  const marker = db.doc(`users/${uid}/private/starter`)
  const itemRefs = STARTER.items.map((id) => db.doc(`items/${id}`))
  const circuitRefs = STARTER.circuits.map((id) => db.doc(`circuits/${id}`))
  const libRef = (id: string) => db.doc(`users/${uid}/library/${id}`)
  const drillRef = (id: string) => db.doc(`users/${uid}/drills/${id}`)

  const res = await db.runTransaction(async (tx): Promise<StarterRes> => {
    const [user, mark] = await Promise.all([tx.get(userRef), tx.get(marker)])
    if (!user.exists) throw new HttpError('bad_request', 'make your dancer first')
    if (mark.exists) return { added: false, items: 0, circuits: 0 }
    const [items, circuits] = await Promise.all([tx.getAll(...itemRefs), tx.getAll(...circuitRefs)])
    const itemIds = items.filter((s) => s.exists).map((s) => s.id)
    const circuitIds = circuits.filter((s) => s.exists).map((s) => s.id)
    // Nothing seeded yet (a fresh project): leave it to a later call.
    if (itemIds.length + circuitIds.length === 0) return { added: false, items: 0, circuits: 0 }
    const ids = [...itemIds, ...circuitIds]
    const [libs, drills] = await Promise.all([
      tx.getAll(...ids.map(libRef)),
      itemIds.length ? tx.getAll(...itemIds.map(drillRef)) : Promise.resolve([]),
    ])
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
