// "Share my studio nearby" (J5).
//
// POST /nearby {lat, lng, on}: on stores nearby/{uid} = {geohash6, eventId?,
// expiresAt: now + 3 h}; the coordinates are turned into the 6-character cell
// (about 1.2 × 0.6 km) here and dropped. They are never stored or logged.
// on:false deletes the document.
//
// GET /nearby: everyone else sharing in your cell or the 8 around it, or
// checked in "here" at the same event tonight. Only while both of you are
// sharing and neither document has expired (checked here: TTL deletion is
// lazy). Blocked pairs never see each other.
import { Hono } from 'hono'
import type { DocumentData, DocumentSnapshot, Firestore } from 'firebase-admin/firestore'
import { NearbyReq, checkinId, friendshipId, geohash } from '@8bit/shared'
import type { EventDoc, NearbyPerson, NearbyRes, UserDoc } from '@8bit/shared'
import { body, type Env } from '../http.ts'
import { neighbours } from '../social/geo.ts'
import { live, millis, toStamp } from '../social/stamp.ts'
import { tonight } from '../social/time.ts'

export const NEARBY_TTL_MS = 3 * 3600_000

const OFF: NearbyRes = { on: false, expiresAt: null, people: [] }
const WHERE_ORDER: Record<NearbyPerson['where'], number> = { here: 0, event: 1, close: 2 }

/** The cell and the 8 around it. */
const area = (cell: string) => [cell, ...neighbours(cell)]

/**
 * The event you're checked in "here" at tonight, if any. A "here" check-in is
 * within 300 m of the venue, so only events in your cell or a neighbouring one
 * can match.
 */
async function hereTonight(db: Firestore, uid: string, cell: string, now: Date): Promise<string | undefined> {
  const found = await Promise.all(area(cell).map((c) =>
    db.collection('events').where('geo.geohash', '>=', c).where('geo.geohash', '<=', `${c}`).get()))
  for (const snap of found) {
    for (const ev of snap.docs) {
      const occ = tonight(ev.data() as EventDoc, now)
      if (!occ) continue
      const mine = await db.doc(`checkins/${checkinId(ev.id, occ.day)}/people/${uid}`).get()
      if (mine.exists && mine.get('status') === 'here' && live(mine.get('expiresAt'), now)) return ev.id
    }
  }
  return undefined
}

async function getAll(db: Firestore, paths: string[]): Promise<DocumentSnapshot<DocumentData>[]> {
  return paths.length ? db.getAll(...paths.map((p) => db.doc(p))) : []
}

export async function whoIsNearby(db: Firestore, uid: string, now: Date): Promise<NearbyRes> {
  const ref = db.doc(`nearby/${uid}`)
  const mine = await ref.get()
  if (!mine.exists) return OFF
  if (!live(mine.get('expiresAt'), now)) {
    await ref.delete()
    return OFF
  }
  const cell = mine.get('geohash6') as string
  const eventId = mine.get('eventId') as string | undefined
  const [byCell, byEvent] = await Promise.all([
    db.collection('nearby').where('geohash6', 'in', area(cell)).get(),
    eventId ? db.collection('nearby').where('eventId', '==', eventId).get() : null,
  ])
  const others = new Map<string, DocumentData>()
  for (const d of [...byCell.docs, ...(byEvent?.docs ?? [])]) {
    if (d.id !== uid && live(d.get('expiresAt'), now)) others.set(d.id, d.data())
  }
  const ids = [...others.keys()]
  const [blockedByMe, blockedMe, users, friendships] = await Promise.all([
    getAll(db, ids.map((id) => `users/${uid}/blocks/${id}`)),
    getAll(db, ids.map((id) => `users/${id}/blocks/${uid}`)),
    getAll(db, ids.map((id) => `users/${id}`)),
    getAll(db, ids.map((id) => `friendships/${friendshipId(uid, id)}`)),
  ])
  const people: NearbyPerson[] = []
  ids.forEach((id, i) => {
    if (blockedByMe[i].exists || blockedMe[i].exists || !users[i].exists) return
    const u = users[i].data() as UserDoc
    const d = others.get(id)!
    const where: NearbyPerson['where'] =
      eventId && d.eventId === eventId ? 'event' : d.geohash6 === cell ? 'here' : 'close'
    people.push({
      uid: id, handle: u.handle, displayName: u.displayName, sprite: u.sprite, catchphrase: u.catchphrase,
      isFriend: friendships[i].exists, where,
    })
  })
  people.sort((a, b) => WHERE_ORDER[a.where] - WHERE_ORDER[b.where] || a.displayName.localeCompare(b.displayName))
  return { on: true, expiresAt: new Date(millis(mine.get('expiresAt'))!).toISOString(), people }
}

export const nearbyRoutes = new Hono<Env>()
  .post('/nearby', async (c) => {
    const req = await body(c, NearbyReq)
    const uid = c.get('uid')
    const { db, now } = c.var.deps
    const ref = db.doc(`nearby/${uid}`)
    if (!req.on) {
      await ref.delete()
      return c.json(OFF)
    }
    const at = now()
    const cell = geohash.encode(req.lat, req.lng, 6)
    const eventId = await hereTonight(db, uid, cell, at)
    // Exactly these three fields: no coordinates, ever.
    await ref.set({
      geohash6: cell,
      ...(eventId ? { eventId } : {}),
      expiresAt: toStamp(new Date(at.getTime() + NEARBY_TTL_MS)),
    })
    return c.json(await whoIsNearby(db, uid, at))
  })
  .get('/nearby', async (c) => {
    const { db, now } = c.var.deps
    return c.json(await whoIsNearby(db, c.get('uid'), now()))
  })
