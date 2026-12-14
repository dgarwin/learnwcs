// The api service (TECH_DESIGN.md section 4). Wave 0: every route exists and
// returns 501 in the shared error format. WS-BE-CORE fills them in.
import { Hono } from 'hono'
import type { Context } from 'hono'
import { API_ROUTES } from '@8bit/shared'
import type { ApiError, ApiErrorCode } from '@8bit/shared'
import { openapi } from './openapi.ts'

const STATUS: Record<ApiErrorCode, 400 | 401 | 403 | 404 | 409 | 429 | 500 | 501> = {
  bad_request: 400, unauthenticated: 401, forbidden: 403, not_found: 404, conflict: 409,
  rate_limited: 429, internal: 500, not_implemented: 501,
}

export function errorBody(code: ApiErrorCode, message: string, details?: unknown): ApiError {
  return { error: { code, message, ...(details === undefined ? {} : { details }) } }
}

export function fail(c: Context, code: ApiErrorCode, message: string, details?: unknown) {
  return c.json(errorBody(code, message, details), STATUS[code])
}

export function createApp(version = process.env.K_REVISION ?? 'dev') {
  const app = new Hono()

  app.get('/healthz', (c) => c.json({ ok: true as const, service: 'api', version }))
  app.get('/openapi.json', (c) => c.json(openapi()))

  for (const r of API_ROUTES) {
    if (r.path === '/healthz') continue
    const handler = (c: Context) => fail(c, 'not_implemented', `${r.method} ${r.path} is not built yet`)
    if (r.method === 'GET') app.get(r.path, handler)
    else app.post(r.path, handler)
  }

  // Firebase Hosting rewrites /api/** to this service without stripping the
  // prefix, so every route answers both with and without /api.
  const root = new Hono()
  root.route('/api', app)
  root.route('/', app)
  root.notFound((c) => fail(c, 'not_found', 'no such route'))
  root.onError((err, c) => {
    console.error(JSON.stringify({ severity: 'ERROR', message: err.message, stack: err.stack }))
    return fail(c, 'internal', 'something went wrong')
  })
  return root
}
