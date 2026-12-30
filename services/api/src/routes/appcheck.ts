// WS-LAUNCH: App Check. In production (REQUIRE_APP_CHECK=true) every request
// must carry a valid App Check token in X-Firebase-AppCheck, so only our own
// web app (reCAPTCHA Enterprise attested) can call the api. Health checks and
// the OpenAPI document stay open. Dev, the emulator and tests leave it off.
import { createMiddleware } from 'hono/factory'
import { HttpError } from '../errors.ts'
import type { Env } from '../http.ts'

export const APP_CHECK_HEADER = 'x-firebase-appcheck'

// /mcp: AI assistants aren't our web app; they sign in with a personal key instead.
const OPEN = new Set(['/healthz', '/health', '/openapi.json', '/mcp'])

/** REQUIRE_APP_CHECK=true turns it on; anything else (unset in dev and tests) leaves it off. */
export function appCheckRequired(env: Record<string, string | undefined> = process.env): boolean {
  return env.REQUIRE_APP_CHECK === 'true'
}

export const requireAppCheck = createMiddleware<Env>(async (c, next) => {
  const deps = c.var.deps
  const path = c.req.path.replace(/^\/api(?=\/)/, '')
  if (!deps.requireAppCheck || OPEN.has(path) || c.req.method === 'OPTIONS') return next()
  const token = c.req.header(APP_CHECK_HEADER)
  if (!token) throw new HttpError('unauthenticated', 'this app could not be verified (App Check token missing)')
  try {
    await deps.appCheck.verifyToken(token)
  } catch {
    throw new HttpError('unauthenticated', 'this app could not be verified (App Check token not valid)')
  }
  await next()
})
