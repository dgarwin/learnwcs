// POST /shares {id, kind, title, drills}: a share link for a drill or a
// collection. DELETE /shares/:id takes your own link down (the drill or
// collection was made private). The link page (/shared/:id) reads shares/{id} with no sign-in,
// so only this route writes it: who shared it comes from their profile, and
// someone else's link under the same id is never overwritten.
import { Hono } from 'hono'
import { ShareReq } from '@8bit/shared'
import type { ShareDoc, UserDoc } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'

export const linkRoutes = new Hono<Env>().post('/shares', async (c) => {
  const req = await body(c, ShareReq)
  const { db, now } = c.var.deps
  const uid = c.get('uid')
  const me = (await db.collection('users').doc(uid).get()).data() as UserDoc | undefined
  if (!me) throw new HttpError('not_found', 'save your dancer first')
  const doc: ShareDoc = {
    kind: req.kind, owner: uid, by: { name: me.displayName, handle: me.handle, sprite: me.sprite, ...(me.move ? { move: me.move } : {}) },
    title: req.title, drills: req.drills, updatedAt: now().toISOString(),
  }
  const id = await db.runTransaction(async (tx) => {
    const ref = db.collection('shares').doc(req.id)
    const prev = await tx.get(ref)
    const at = prev.exists && (prev.data() as ShareDoc).owner !== uid ? db.collection('shares').doc() : ref
    tx.set(at, doc)
    return at.id
  })
  return c.json({ id })
}).delete('/shares/:id', async (c) => {
  const id = c.req.param('id')
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new HttpError('bad_request', 'not a share link')
  const { db } = c.var.deps
  const uid = c.get('uid')
  const ref = db.collection('shares').doc(id)
  await db.runTransaction(async (tx) => {
    const prev = await tx.get(ref)
    // Someone else's link (or none): nothing of yours to take down.
    if (prev.exists && (prev.data() as ShareDoc).owner === uid) tx.delete(ref)
  })
  return c.json({ ok: true as const })
})
