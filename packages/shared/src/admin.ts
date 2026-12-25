// The admin portal's shapes (/admin in the app, /admin/* on the api; only for
// the custom claim admin: true). Dances are events; people can be made coaches.
import { z } from 'zod'
import { BugDoc, EventDoc, Id } from './schemas.ts'

/** POST /admin/events: a new dance (no id) or a change to one. The api works out the geohash. */
export const AdminEventReq = z.strictObject({
  id: Id.optional(),
  name: z.string().trim().min(1).max(60),
  schedule: z.string().regex(/^FREQ=/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  tz: z.string().min(1).max(64),
  venue: z.string().trim().min(1).max(80),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  scene: z.string().regex(/^[a-z0-9-]{2,20}$/),
  code: z.string().regex(/^[A-Z0-9]{4,10}$/),
})
export type AdminEventReq = z.infer<typeof AdminEventReq>

export const AdminEvent = EventDoc.extend({ id: Id })
export type AdminEvent = z.infer<typeof AdminEvent>
export const AdminEventsRes = z.strictObject({ events: z.array(AdminEvent) })

export const AdminPerson = z.strictObject({
  uid: Id, handle: z.string(), displayName: z.string(), homeScene: z.string(), coach: z.boolean(),
})
export type AdminPerson = z.infer<typeof AdminPerson>
export const AdminPeopleRes = z.strictObject({ people: z.array(AdminPerson) })

/** POST /admin/people/:uid */
export const AdminCoachReq = z.strictObject({ coach: z.boolean() })

/** GET /admin/bugs: open bug reports, newest first. */
export const AdminBug = BugDoc.extend({ id: Id, handle: z.string().optional() })
export type AdminBug = z.infer<typeof AdminBug>
export const AdminBugsRes = z.strictObject({ bugs: z.array(AdminBug) })
