// Middleware and helpers shared by the routes: auth, rate limiting, body
// validation and request logs.
import { createMiddleware } from 'hono/factory'
import type { Context } from 'hono'
import type { z } from 'zod'
import type { Deps } from './deps.ts'
import { HttpError } from './errors.ts'
import type { RateLimiter } from './ratelimit.ts'

export interface Env {
  Variables: {
    uid: string
    deps: Deps
  }
}

export type Ctx = Context<Env>

/** Verifies `Authorization: Bearer <Firebase ID token>` and sets `uid`. */
export const requireAuth = createMiddleware<Env>(async (c, next) => {
  const header = c.req.header('authorization') ?? ''
  const m = /^Bearer\s+(\S+)$/i.exec(header)
  if (!m) throw new HttpError('unauthenticated', 'sign in first: send a Firebase ID token as "Authorization: Bearer <token>"')
  let uid: string
  try {
    uid = (await c.var.deps.auth.verifyIdToken(m[1])).uid
  } catch {
    throw new HttpError('unauthenticated', 'that sign-in token is not valid or has expired')
  }
  c.set('uid', uid)
  await next()
})

/** The caller's key for rate limiting: their uid, or their IP for public routes. */
function callerKey(c: Ctx): string {
  const uid = c.get('uid')
  if (uid) return `uid:${uid}`
  const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
  return `ip:${ip || 'unknown'}`
}

export function rateLimit(limiter: RateLimiter) {
  return createMiddleware<Env>(async (c, next) => {
    const wait = limiter.take(callerKey(c))
    if (wait > 0) {
      c.header('Retry-After', String(wait))
      throw new HttpError('rate_limited', 'slow down a little and try again shortly', { retryAfterSec: wait })
    }
    await next()
  })
}

/** Parses the JSON body with a shared schema, or throws 400 bad_request with the issues. */
export async function body<S extends z.ZodType>(c: Ctx, schema: S): Promise<z.infer<S>> {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    throw new HttpError('bad_request', 'the body must be JSON')
  }
  const r = schema.safeParse(raw)
  if (!r.success) {
    const details = r.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }))
    throw new HttpError('bad_request', 'the request is not valid', details)
  }
  return r.data
}

/** One structured log line per request, in Cloud Logging's shape. */
export const requestLog = createMiddleware<Env>(async (c, next) => {
  const start = performance.now()
  await next()
  const status = c.res.status
  const deps = c.var.deps
  const trace = c.req.header('x-cloud-trace-context')?.split('/')[0]
  const project = process.env.GOOGLE_CLOUD_PROJECT
  deps.log({
    severity: status >= 500 ? 'ERROR' : status >= 400 ? 'WARNING' : 'INFO',
    message: `${c.req.method} ${c.req.path} ${status}`,
    httpRequest: {
      requestMethod: c.req.method,
      requestUrl: c.req.path,
      status,
      latency: `${((performance.now() - start) / 1000).toFixed(3)}s`,
      userAgent: c.req.header('user-agent'),
      remoteIp: c.req.header('x-forwarded-for')?.split(',')[0]?.trim(),
    },
    ...(c.get('uid') ? { uid: c.get('uid') } : {}),
    ...(trace && project ? { 'logging.googleapis.com/trace': `projects/${project}/traces/${trace}` } : {}),
  })
})
