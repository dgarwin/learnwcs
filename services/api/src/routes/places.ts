// POST /places {eventCode}: adds an event to your world from its poster code (S14).
import { Hono } from 'hono'
import { AddPlaceReq } from '@8bit/shared'
import type { AddPlaceRes, EventDoc, PlaceDoc } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'
import { alreadyExists } from './common.ts'

export const placeRoutes = new Hono<Env>().post('/places', async (c) => {
  const { eventCode } = await body(c, AddPlaceReq)
  const uid = c.get('uid')
  const { db, now } = c.var.deps
  const found = await db.collection('events').where('code', '==', eventCode).limit(1).get()
  if (found.empty) throw new HttpError('not_found', 'no event has that code')
  const ev = found.docs[0]
  const place: PlaceDoc = { addedAt: now().toISOString(), via: 'qr' }
  let created = true
  try {
    await db.doc(`users/${uid}/places/${ev.id}`).create(place)
  } catch (err) {
    if (!alreadyExists(err)) throw err
    created = false
  }
  return c.json({ eventId: ev.id, event: ev.data() as EventDoc, created } satisfies AddPlaceRes)
})
