// The api service (TECH_DESIGN.md section 4): Hono on Cloud Run, with
// firebase-admin for Auth and Firestore. createApp(deps) takes the Firestore
// and Auth instances so tests can run it against the emulator.
//
// Every response is JSON. Errors always have the shared ApiError shape.
import { Hono } from 'hono'
import type { Context } from 'hono'
import { API_ROUTES } from '@8bit/shared'
import { adminDeps, jsonLog, type Deps, type DepsInput } from './deps.ts'
import { HttpError, errorBody, fail, STATUS } from './errors.ts'
import { rateLimit, requestLog, requireAuth, type Env } from './http.ts'
import { openapi } from './openapi.ts'
import { RateLimiter } from './ratelimit.ts'
import { friendRoutes } from './routes/friends.ts'
import { handleRoutes } from './routes/handles.ts'
import { placeRoutes } from './routes/places.ts'
import { profileRoutes } from './routes/profile.ts'
import { pushRoutes } from './routes/push.ts'
import { reportRoutes } from './routes/reports.ts'
import { bugRoutes } from './routes/bugs.ts'
import { linkRoutes } from './routes/links.ts'
import { songRoutes } from './routes/song.ts'
import { smartRoutes } from './routes/smart.ts'
import { anthropicModel, type SmartModel } from './smart/model.ts'
import { checkinRoutes } from './routes/checkins.ts'
import { nearbyRoutes } from './routes/nearby.ts'
import { worldRoutes } from './routes/world.ts'
import { starterRoutes } from './routes/starter.ts'
import { firstFriendRoutes } from './routes/firstFriend.ts'
import { localRoutes } from './routes/local.ts'
import { analyticsRoutes } from './routes/analytics.ts'
import { keyRoutes } from './routes/keys.ts'
import { mcpRoutes, requireKey } from './mcp/server.ts'
import { defaultAnalyticsDeps } from './routes/analyticsSink.ts'
// ---- WS-LAUNCH ----
import { appCheckRequired, requireAppCheck } from './routes/appcheck.ts'
import { mountLaunch } from './routes/launch.ts'
// ---- end WS-LAUNCH ----

export { errorBody, fail, HttpError }

/** Routes built here. The rest of API_ROUTES answer 501 until their workstream lands. */
const BUILT = new Set(['/healthz', '/u/:handle', '/handles/claim', '/friends', '/places', '/push/register', '/reports', '/bugs', '/shares', '/shares/:id', '/checkins', '/nearby', '/world', '/me/starter', '/me/first-friend', '/me/local', '/analytics', '/song', '/me/keys', '/me/keys/:id'])

export function createApp(input: DepsInput | string = {}) {
  const opts: DepsInput = typeof input === 'string' ? { version: input } : input
  let analytics: Deps['analytics'] | undefined
  let smartModel: SmartModel | null | undefined
  // db and auth are resolved on first use, so /healthz and the 501 stubs never touch credentials.
  const deps: Deps = {
    get db() {
      return opts.db ?? adminDeps().db
    },
    get auth() {
      return opts.auth ?? adminDeps().auth
    },
    now: opts.now ?? (() => new Date()),
    log: opts.log ?? jsonLog,
    fetch: opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a)),
    // Made once, on first use; null without the federation settings (the word match answers).
    get smartModel() {
      if (smartModel === undefined) smartModel = opts.smartModel !== undefined ? opts.smartModel : anthropicModel()
      return smartModel
    },
    rateLimit: opts.rateLimit ?? { capacity: 60, refillPerSec: 1 },
    version: opts.version ?? process.env.K_REVISION ?? 'dev',
    // WS-ANALYTICS: the sink and ledger are made on first use, so the db stays lazy.
    get analytics() {
      analytics ??= { ...defaultAnalyticsDeps(() => deps.db), ...opts.analytics }
      return analytics
    },
    // ---- WS-LAUNCH ----
    requireAppCheck: opts.requireAppCheck ?? appCheckRequired(),
    get appCheck() {
      return opts.appCheck ?? adminDeps().appCheck
    },
    // ---- end WS-LAUNCH ----
  }
  const limiter = new RateLimiter(deps.rateLimit)
  const limited = rateLimit(limiter)
  // WS-LAUNCH: a smaller bucket for writes that could be abused (reports, blocks, account, moderation).
  const strict = rateLimit(new RateLimiter(opts.strictRateLimit ?? { capacity: 10, refillPerSec: 1 / 30 }))

  const onError = (err: Error, c: Context<Env>) => {
    if (err instanceof HttpError) return fail(c, err.code, err.message, err.details)
    deps.log({ severity: 'ERROR', message: err.message, stack: err.stack, path: c.req.path })
    return c.json(errorBody('internal', 'something went wrong'), STATUS.internal)
  }

  const app = new Hono<Env>()
  app.onError(onError)
  app.get('/healthz', (c) => c.json({ ok: true as const, service: 'api', version: deps.version }))
  // /health too: Cloud Run's front end answers some paths ending in z itself, so the deploy smoke test uses this one.
  app.get('/health', (c) => c.json({ ok: true as const, service: 'api', version: deps.version }))
  app.get('/openapi.json', (c) => c.json(openapi()))

  app.use('/u/*', limited)
  app.use('/song', limited)
  // One middleware per path: GET and POST /nearby share it.
  const authed = new Set(API_ROUTES.filter((r) => r.auth && BUILT.has(r.path)).map((r) => r.path))
  for (const path of authed) app.use(path, requireAuth, limited)
  // WS-ANALYTICS: /analytics is not in the shared route table, so it is wired here.
  app.use('/analytics', requireAuth, limited)
  app.use('/analytics/activity', requireAuth, limited)
  // Smart training: not in the shared route table (its schemas live in shared/smart.ts).
  app.use('/smart/*', requireAuth, limited)
  mountLaunch(app, limited, strict) // WS-LAUNCH
  // MCP: a personal key, not a Firebase token, says who's calling.
  app.use('/mcp', requireKey, limited)

  app.route('/', profileRoutes)
  app.route('/', handleRoutes)
  app.route('/', friendRoutes)
  app.route('/', placeRoutes)
  app.route('/', reportRoutes)
  app.route('/', bugRoutes)
  app.route('/', linkRoutes)
  app.route('/', songRoutes(() => deps.fetch))
  app.route('/', smartRoutes(() => deps.smartModel))
  app.route('/', pushRoutes)
  app.route('/', checkinRoutes)
  app.route('/', nearbyRoutes)
  app.route('/', worldRoutes)
  app.route('/', starterRoutes)
  app.route('/', firstFriendRoutes)
  app.route('/', localRoutes)
  app.route('/', keyRoutes)
  app.route('/', mcpRoutes)
  app.route('/', analyticsRoutes(() => deps.analytics))
  // WS-INT's route reads `uid`, which requireAuth (mounted above) has set.

  for (const r of API_ROUTES) {
    if (BUILT.has(r.path)) continue
    const handler = (c: Context<Env>) => fail(c, 'not_implemented', `${r.method} ${r.path} is not built yet`)
    if (r.method === 'GET') app.get(r.path, handler)
    else app.post(r.path, handler)
  }

  // Firebase Hosting rewrites /api/** to this service without stripping the
  // prefix, so every route answers both with and without /api.
  const root = new Hono<Env>()
  root.use('*', async (c, next) => {
    c.set('deps', deps)
    await next()
  })
  root.use('*', requestLog)
  root.use('*', requireAppCheck) // WS-LAUNCH
  root.route('/api', app)
  root.route('/', app)
  root.notFound((c) => fail(c, 'not_found', 'no such route'))
  root.onError(onError)
  return root
}
