// POST /reports {targetKind, id, reason, block?}: a report for moderation.
// Blocking a user also ends any friendship, both ways.
import { Hono } from 'hono'
import { ReportReq, friendshipId } from '@8bit/shared'
import type { BlockDoc, ReportDoc } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'

export const reportRoutes = new Hono<Env>().post('/reports', async (c) => {
  const req = await body(c, ReportReq)
  const uid = c.get('uid')
  const { db, now } = c.var.deps
  const blocking = req.block === true && req.targetKind === 'user'
  if (blocking && req.id === uid) throw new HttpError('bad_request', 'you cannot block yourself')
  const at = now().toISOString()
  const report: ReportDoc = { from: uid, targetKind: req.targetKind, targetId: req.id, reason: req.reason, createdAt: at }
  const batch = db.batch()
  batch.create(db.collection('reports').doc(), report)
  if (blocking) {
    batch.set(db.doc(`users/${uid}/blocks/${req.id}`), { createdAt: at } satisfies BlockDoc)
    batch.delete(db.doc(`friendships/${friendshipId(uid, req.id)}`))
  }
  await batch.commit()
  return c.json({ ok: true as const })
})
