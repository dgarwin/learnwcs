// WS-LAUNCH: blocks. users/{uid}/blocks/{other} is written only here (the
// rules let the owner read it). Blocking ends any friendship both ways;
// friends, pokes, nearby and the world already refuse either side of a block.
//
//   GET    /blocks        who I blocked, with the little they need to be recognised
//   POST   /blocks {uid}  block someone (no report needed)
//   DELETE /blocks/:uid   unblock (the friendship does not come back by itself)
import { Hono } from 'hono'
import { z } from 'zod'
import { Id, friendshipId } from '@8bit/shared'
import type { BlockDoc, SpriteLook, UserDoc } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'

export const BlockReq = z.strictObject({ uid: Id })

export interface BlockedPerson {
  uid: string
  handle: string
  displayName: string
  sprite?: SpriteLook
  blockedAt: string
}
export interface BlocksRes {
  blocked: BlockedPerson[]
}

export const blockRoutes = new Hono<Env>()
  .get('/blocks', async (c) => {
    const uid = c.get('uid')
    const { db } = c.var.deps
    const snap = await db.collection(`users/${uid}/blocks`).get()
    if (snap.empty) return c.json({ blocked: [] } satisfies BlocksRes)
    const users = await db.getAll(...snap.docs.map((d) => db.doc(`users/${d.id}`)))
    const blocked: BlockedPerson[] = snap.docs.map((d, i) => {
      const u = users[i].exists ? (users[i].data() as UserDoc) : undefined
      return {
        uid: d.id,
        handle: u?.handle ?? '',
        displayName: u?.displayName ?? 'A dancer who left',
        ...(u ? { sprite: u.sprite } : {}),
        blockedAt: String(d.get('createdAt') ?? ''),
      }
    })
    blocked.sort((a, b) => b.blockedAt.localeCompare(a.blockedAt) || a.uid.localeCompare(b.uid))
    return c.json({ blocked } satisfies BlocksRes)
  })
  .post('/blocks', async (c) => {
    const req = await body(c, BlockReq)
    const uid = c.get('uid')
    const { db, now } = c.var.deps
    if (req.uid === uid) throw new HttpError('bad_request', 'you cannot block yourself')
    const batch = db.batch()
    batch.set(db.doc(`users/${uid}/blocks/${req.uid}`), { createdAt: now().toISOString() } satisfies BlockDoc)
    batch.delete(db.doc(`friendships/${friendshipId(uid, req.uid)}`))
    await batch.commit()
    return c.json({ ok: true as const })
  })
  .delete('/blocks/:uid', async (c) => {
    const other = c.req.param('uid')
    if (!Id.safeParse(other).success) throw new HttpError('bad_request', 'that is not a dancer id')
    await c.var.deps.db.doc(`users/${c.get('uid')}/blocks/${other}`).delete()
    return c.json({ ok: true as const })
  })
