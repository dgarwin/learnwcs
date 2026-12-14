// POST /checkins {eventId, status, lat?, lng?}: "I'm here" or "Dancing from home".
//
// "here" needs the caller within GEOFENCE_M of the venue and the time inside
// the event's hours (its RRULE day, startTime to endTime in its tz, with an
// hour's grace each side). Otherwise 400 with details.reason. "home" is
// always allowed. The coordinates are only compared, never stored or logged.
import { Hono } from 'hono'
import { CheckinReq, checkinId } from '@8bit/shared'
import type { CheckinRes, EventDoc } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'
import { distanceM, GEOFENCE_M } from '../social/geo.ts'
import { toStamp } from '../social/stamp.ts'
import { checkinSlot, CHECKIN_AFTER_END_MS, currentOccurrence } from '../social/time.ts'

export type CheckinRejection = 'location_needed' | 'outside_hours' | 'outside_geofence'

const reject = (reason: CheckinRejection, message: string) => new HttpError('bad_request', message, { reason })

export const checkinRoutes = new Hono<Env>().post('/checkins', async (c) => {
  const req = await body(c, CheckinReq)
  const uid = c.get('uid')
  const { db, now } = c.var.deps
  const at = now()
  const snap = await db.doc(`events/${req.eventId}`).get()
  if (!snap.exists) throw new HttpError('not_found', 'no such event')
  const event = snap.data() as EventDoc

  let slot: { day: string; expiresAt: Date }
  if (req.status === 'here') {
    if (req.lat === undefined || req.lng === undefined) {
      throw reject('location_needed', 'share your location once to check in as here')
    }
    const occ = currentOccurrence(event, at)
    if (!occ) throw reject('outside_hours', `${event.name} is not on right now`)
    if (distanceM({ lat: req.lat, lng: req.lng }, event.geo) > GEOFENCE_M) {
      throw reject('outside_geofence', `you don’t seem to be at ${event.name} yet`)
    }
    slot = { day: occ.day, expiresAt: new Date(occ.end.getTime() + CHECKIN_AFTER_END_MS) }
  } else {
    slot = checkinSlot(event, at)
  }

  await db.doc(`checkins/${checkinId(req.eventId, slot.day)}/people/${uid}`).set({
    status: req.status,
    expiresAt: toStamp(slot.expiresAt),
  })
  return c.json({ status: req.status, expiresAt: slot.expiresAt.toISOString() } satisfies CheckinRes)
})
