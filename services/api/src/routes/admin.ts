// WS-LAUNCH: the moderation list (/admin/reports in the app). Only callers
// whose ID token carries the custom claim admin: true get in; the rules give
// the same people read access to reports/*. Actions:
//
//   GET  /admin/reports              open reports, newest first, with what they point at
//   POST /admin/reports/:id {action} dismiss: close it, nothing else changes
//                                    hide: move the item or circuit out of sight
//                                    (to hiddenContent/{id}), then close it
//
// Closed reports move to reportsResolved/{id} with who closed them and how.
import { Hono } from 'hono'
import { createMiddleware } from 'hono/factory'
import { z } from 'zod'
import { AdminCoachReq, AdminEventReq, Id, geohash } from '@8bit/shared'
import type { AdminBug, AdminEvent, AdminPerson, BugDoc } from '@8bit/shared'
import { FieldValue } from 'firebase-admin/firestore'
import type { CircuitDoc, EventDoc, ItemDoc, ReportDoc, UserDoc } from '@8bit/shared'
import type { Firestore } from 'firebase-admin/firestore'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'

export const AdminActionReq = z.strictObject({ action: z.enum(['dismiss', 'hide']) })

export interface AdminReport {
  id: string
  from: { uid: string; handle?: string }
  targetKind: ReportDoc['targetKind']
  targetId: string
  reason: string
  createdAt: string
  /** What the report points at, for a human to judge. Missing when it is gone. */
  target?: { label: string; owner?: string; url?: string; text?: string }
  /** Hide only works on items and circuits. */
  canHide: boolean
}
export interface AdminReportsRes {
  reports: AdminReport[]
}

/** Verifies the ID token and the admin: true custom claim; sets uid. */
export const requireAdmin = createMiddleware<Env>(async (c, next) => {
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header('authorization') ?? '')
  if (!m) throw new HttpError('unauthenticated', 'sign in first: send a Firebase ID token as "Authorization: Bearer <token>"')
  let claims: Record<string, unknown>
  try {
    claims = (await c.var.deps.auth.verifyIdToken(m[1])) as Record<string, unknown>
  } catch {
    throw new HttpError('unauthenticated', 'that sign-in token is not valid or has expired')
  }
  c.set('uid', String(claims.uid))
  if (claims.admin !== true && !(await listedAdmin(c.var.deps.db, claims))) throw new HttpError('forbidden', 'this page is for the moderators')
  await next()
})

/**
 * Admins can also be listed in config/admins {emails: [...]} (created by hand
 * in the Firebase console; no client can read or write config/*), matched
 * against the sign-in's verified email. Read at most once a minute.
 */
let adminList: { at: number; emails: Set<string> } | null = null
export function resetAdminListCache() {
  adminList = null
}
async function listedAdmin(db: Firestore, claims: Record<string, unknown>): Promise<boolean> {
  const email = typeof claims.email === 'string' && claims.email_verified === true ? claims.email.toLowerCase() : null
  if (!email) return false
  if (!adminList || Date.now() - adminList.at > 60_000) {
    const snap = await db.doc('config/admins').get()
    const emails = snap.get('emails')
    adminList = { at: Date.now(), emails: new Set(Array.isArray(emails) ? emails.filter((e): e is string => typeof e === 'string').map((e) => e.toLowerCase()) : []) }
  }
  return adminList.emails.has(email)
}

async function handleOf(db: Firestore, uid: string): Promise<string | undefined> {
  const s = await db.doc(`users/${uid}`).get()
  return s.exists ? (s.data() as UserDoc).handle : undefined
}

async function describe(db: Firestore, kind: ReportDoc['targetKind'], id: string): Promise<AdminReport['target']> {
  if (kind === 'user') {
    const s = await db.doc(`users/${id}`).get()
    if (!s.exists) return undefined
    const u = s.data() as UserDoc
    return { label: `${u.displayName} (@${u.handle})`, text: u.catchphrase || undefined }
  }
  if (kind === 'event') {
    const s = await db.doc(`events/${id}`).get()
    return s.exists ? { label: (s.data() as EventDoc).name } : undefined
  }
  if (kind === 'item') {
    const s = await db.doc(`items/${id}`).get()
    if (!s.exists) return undefined
    const it = s.data() as ItemDoc
    const owner = it.owner.kind === 'user' ? await handleOf(db, it.owner.id) : it.owner.id
    return { label: `${it.type}: ${it.title}`, owner: owner ? `@${owner}` : undefined, url: it.url, text: it.text }
  }
  const s = await db.doc(`circuits/${id}`).get()
  if (!s.exists) return undefined
  const ci = s.data() as CircuitDoc
  const owner = ci.owner.kind === 'user' ? await handleOf(db, ci.owner.id) : ci.owner.id
  return { label: `collection: ${ci.name}`, owner: owner ? `@${owner}` : undefined }
}

export const adminRoutes = new Hono<Env>()
  .get('/admin/reports', async (c) => {
    const { db } = c.var.deps
    const snap = await db.collection('reports').orderBy('createdAt', 'desc').limit(100).get()
    const reports = await Promise.all(snap.docs.map(async (d): Promise<AdminReport> => {
      const r = d.data() as ReportDoc
      const [handle, target] = await Promise.all([handleOf(db, r.from), describe(db, r.targetKind, r.targetId)])
      return {
        id: d.id, from: { uid: r.from, ...(handle ? { handle } : {}) }, targetKind: r.targetKind, targetId: r.targetId,
        reason: r.reason, createdAt: r.createdAt, ...(target ? { target } : {}),
        canHide: !!target && (r.targetKind === 'item' || r.targetKind === 'circuit'),
      }
    }))
    return c.json({ reports } satisfies AdminReportsRes)
  })
  .post('/admin/reports/:id', async (c) => {
    const id = c.req.param('id')
    if (!Id.safeParse(id).success) throw new HttpError('bad_request', 'that is not a report id')
    const { action } = await body(c, AdminActionReq)
    const { db, now } = c.var.deps
    const by = c.get('uid')
    await db.runTransaction(async (tx) => {
      const ref = db.doc(`reports/${id}`)
      const snap = await tx.get(ref)
      if (!snap.exists) throw new HttpError('not_found', 'that report is already closed')
      const r = snap.data() as ReportDoc
      const at = now().toISOString()
      if (action === 'hide') {
        if (r.targetKind !== 'item' && r.targetKind !== 'circuit') {
          throw new HttpError('bad_request', 'hide works on items and collections; dismiss this one and act in the console')
        }
        const target = db.doc(`${r.targetKind === 'item' ? 'items' : 'circuits'}/${r.targetId}`)
        const t = await tx.get(target)
        if (t.exists) {
          tx.set(db.doc(`hiddenContent/${r.targetId}`), { kind: r.targetKind, doc: t.data(), hiddenAt: at, by, reportId: id })
          tx.delete(target)
        }
      }
      tx.set(db.doc(`reportsResolved/${id}`), { ...r, action, by, resolvedAt: at })
      tx.delete(ref)
    })
    return c.json({ ok: true as const })
  })
  // ---- dances (events) ----
  .get('/admin/events', async (c) => {
    const snap = await c.var.deps.db.collection('events').get()
    const events = snap.docs.map((d): AdminEvent => ({ id: d.id, ...(d.data() as EventDoc) })).sort((a, b) => a.name.localeCompare(b.name))
    return c.json({ events })
  })
  .post('/admin/events', async (c) => {
    const { id, lat, lng, ...rest } = await body(c, AdminEventReq)
    const { db } = c.var.deps
    const same = await db.collection('events').where('code', '==', rest.code).limit(2).get()
    if (same.docs.some((d) => d.id !== id)) throw new HttpError('conflict', 'another dance already has that poster code')
    const ref = id ? db.doc(`events/${id}`) : db.collection('events').doc()
    if (id && !(await ref.get()).exists) throw new HttpError('not_found', 'no dance with that id')
    const prev = id ? ((await ref.get()).data() as EventDoc) : undefined
    const doc: EventDoc = { ...rest, geo: { lat, lng, geohash: geohash.encode(lat, lng, 6) }, ...(prev?.sprite ? { sprite: prev.sprite } : {}) }
    await ref.set(doc)
    return c.json({ id: ref.id, ...doc } satisfies AdminEvent)
  })
  // ---- people and coaches ----
  .get('/admin/people', async (c) => {
    const q = (c.req.query('q') ?? '').trim().toLowerCase().replace(/^@/, '')
    const { db } = c.var.deps
    const users = db.collection('users')
    const snap = q
      ? await users.where('handle', '>=', q).where('handle', '<', `${q}\uf8ff`).limit(20).get()
      : await users.orderBy('createdAt', 'desc').limit(20).get()
    const people = snap.docs.map((d): AdminPerson => {
      const u = d.data() as UserDoc
      return { uid: d.id, handle: u.handle, displayName: u.displayName, homeScene: u.homeScene, coach: u.coach === true }
    })
    return c.json({ people })
  })
  .post('/admin/people/:uid', async (c) => {
    const uid = c.req.param('uid')
    if (!Id.safeParse(uid).success) throw new HttpError('bad_request', 'that is not a dancer id')
    const { coach } = await body(c, AdminCoachReq)
    const ref = c.var.deps.db.doc(`users/${uid}`)
    if (!(await ref.get()).exists) throw new HttpError('not_found', 'no dancer with that id')
    await ref.update({ coach: coach ? true : FieldValue.delete() })
    return c.json({ ok: true as const })
  })
  // Bug reports from the app: read them, then close them (they're deleted).
  .get('/admin/bugs', async (c) => {
    const { db } = c.var.deps
    const snap = await db.collection('bugReports').orderBy('createdAt', 'desc').limit(100).get()
    const bugs = await Promise.all(snap.docs.map(async (d): Promise<AdminBug> => {
      const b = d.data() as BugDoc
      const handle = await handleOf(db, b.from)
      return { id: d.id, ...b, ...(handle ? { handle } : {}) }
    }))
    return c.json({ bugs })
  })
  .post('/admin/bugs/:id', async (c) => {
    const id = c.req.param('id')
    if (!Id.safeParse(id).success) throw new HttpError('bad_request', 'that is not a bug report id')
    await c.var.deps.db.doc(`bugReports/${id}`).delete()
    return c.json({ ok: true as const })
  })
