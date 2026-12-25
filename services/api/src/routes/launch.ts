// WS-LAUNCH: mounts blocks, admin, account and share-id routes, with auth and
// rate limits. Writes that could be abused (reports, blocks, deleting an
// account, moderation actions) get a stricter bucket on top of the general one.
import type { Hono, MiddlewareHandler } from 'hono'
import { requireAuth, type Env } from '../http.ts'
import { accountRoutes } from './account.ts'
import { adminRoutes, requireAdmin } from './admin.ts'
import { blockRoutes } from './blocks.ts'
import { shareRoutes } from './share.ts'

/** Paths this module serves (the app's BUILT set lists the shared contract's routes). */
export const LAUNCH_PATHS = ['/blocks', '/blocks/:uid', '/admin/reports', '/admin/reports/:id', '/admin/bugs', '/admin/bugs/:id', '/account', '/share/ids'] as const

export function mountLaunch(app: Hono<Env>, limited: MiddlewareHandler<Env>, strict: MiddlewareHandler<Env>) {
  // '/x/*' also matches '/x' itself in Hono, so each prefix is used once.
  app.use('/blocks/*', requireAuth, limited)
  app.use('/account', requireAuth, limited, strict)
  app.use('/share/ids', requireAuth, limited)
  app.use('/admin/*', requireAdmin, limited)
  // Writes: one bucket per caller across all of these.
  for (const p of ['/reports', '/bugs', '/shares', '/blocks/*', '/admin/*']) {
    app.use(p, async (c, next) => (c.req.method === 'GET' ? next() : strict(c, next)))
  }
  app.route('/', blockRoutes)
  app.route('/', adminRoutes)
  app.route('/', accountRoutes)
  app.route('/', shareRoutes)
}
