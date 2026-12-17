// POST /me/local {lat, lng}: your local dance, from where the phone is, once.
// The nearest event within LOCAL_RADIUS_M goes into your places, and its scene
// becomes your home scene (the DC board becomes your city's). The position is
// only used to pick the event: it is never written anywhere.
import { Hono } from 'hono'
import { LOCAL_RADIUS_M, LocalReq, geo } from '@8bit/shared'
import type { EventDoc, LocalRes, PlaceDoc } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'
import { alreadyExists } from './common.ts'

export const localRoutes = new Hono<Env>().post('/me/local', async (c) => {
  const here = await body(c, LocalReq)
  const uid = c.get('uid')
  const { db, now } = c.var.deps
  const user = db.doc(`users/${uid}`)
  if (!(await user.get()).exists) throw new HttpError('bad_request', 'make your dancer first')

  let best: { id: string; event: EventDoc; m: number } | null = null
  for (const d of (await db.collection('events').get()).docs) {
    const event = d.data() as EventDoc
    const m = geo.distanceM(here, event.geo)
    if (!best || m < best.m) best = { id: d.id, event, m }
  }
  if (!best || best.m > LOCAL_RADIUS_M) {
    const nearest = best ? { name: best.event.name, km: Math.round(best.m / 1000) } : null
    return c.json({ found: null, scene: null, nearest } satisfies LocalRes)
  }

  const place: PlaceDoc = { addedAt: now().toISOString(), via: 'nearby' }
  let created = true
  try {
    await db.doc(`users/${uid}/places/${best.id}`).create(place)
  } catch (err) {
    if (!alreadyExists(err)) throw err
    created = false
  }
  await user.update({ homeScene: best.event.scene })
  return c.json({ found: { eventId: best.id, event: best.event, created }, scene: best.event.scene, nearest: null } satisfies LocalRes)
})
