// POST /bugs {text, context}: a bug report from the app, for us to read in
// /admin/bugs. The context is what the person saw on the form before sending.
import { Hono } from 'hono'
import { BugReq } from '@8bit/shared'
import type { BugDoc } from '@8bit/shared'
import { body, type Env } from '../http.ts'

export const bugRoutes = new Hono<Env>().post('/bugs', async (c) => {
  const req = await body(c, BugReq)
  const { db, now } = c.var.deps
  const doc: BugDoc = { from: c.get('uid'), text: req.text, context: req.context, createdAt: now().toISOString() }
  await db.collection('bugReports').doc().create(doc)
  return c.json({ ok: true as const })
})
