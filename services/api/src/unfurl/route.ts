// POST /unfurl as a self-contained Hono sub-app. The api's auth middleware
// must run first and set `uid`; without it the route answers 401.
import { Hono, type Context } from 'hono'
import { UnfurlReq } from '@8bit/shared'
import type { ApiError, ApiErrorCode } from '@8bit/shared'
import { systemLookup } from './transport.ts'
import { UnfurlError } from './ssrf.ts'
import { unfurl, type UnfurlDeps } from './unfurl.ts'

export type UnfurlEnv = { Variables: { uid?: string } }

const STATUS = { bad_request: 400, unauthenticated: 401, internal: 500 } as const

function fail(c: Context, code: keyof typeof STATUS & ApiErrorCode, message: string, details?: unknown) {
  const body: ApiError = { error: { code, message, ...(details === undefined ? {} : { details }) } }
  return c.json(body, STATUS[code])
}

export function createUnfurlRoute(deps: UnfurlDeps) {
  const full = { ...deps, lookup: deps.lookup ?? systemLookup }
  const app = new Hono<UnfurlEnv>()
  app.post('/unfurl', async (c) => {
    if (!c.get('uid')) return fail(c, 'unauthenticated', 'sign in first')
    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      return fail(c, 'bad_request', 'the body must be JSON')
    }
    const req = UnfurlReq.safeParse(raw)
    if (!req.success) return fail(c, 'bad_request', 'give a valid http(s) url', req.error.issues)
    try {
      return c.json(await unfurl(req.data.url, full))
    } catch (e) {
      if (e instanceof UnfurlError) return fail(c, 'bad_request', e.message, { reason: e.reason })
      console.error(JSON.stringify({ severity: 'ERROR', message: 'unfurl failed', error: String(e), stack: (e as Error)?.stack }))
      return fail(c, 'internal', 'something went wrong')
    }
  })
  return app
}
