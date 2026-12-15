// GET /u/:handle (public): the landing page's view of someone (S1).
import { Hono } from 'hono'
import { Handle } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import type { Env } from '../http.ts'
import { publicProfile, uidOfHandle } from './common.ts'

export const profileRoutes = new Hono<Env>().get('/u/:handle', async (c) => {
  const handle = c.req.param('handle').toLowerCase()
  if (!Handle.safeParse(handle).success) throw new HttpError('bad_request', 'a handle is 3 to 20 letters, digits or underscores')
  const { db } = c.var.deps
  const uid = await uidOfHandle(db, handle)
  if (!uid) throw new HttpError('not_found', `no one is called @${handle}`)
  const profile = await publicProfile(db, uid)
  c.header('Cache-Control', 'public, max-age=60')
  return c.json(profile)
})
