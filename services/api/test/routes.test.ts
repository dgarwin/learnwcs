// Unit tests that need no emulator: the route table, auth, validation, rate
// limits, logs and the error format. Firestore is never reached here.
import { describe, expect, it } from 'vitest'
import { API_ROUTES, ApiError, HealthRes, UnfurlResult } from '@8bit/shared'
import { createApp } from '../src/app.ts'
import type { LogEntry, TokenVerifier } from '../src/deps.ts'
import { RateLimiter } from '../src/ratelimit.ts'
import { handleFromCode } from '../src/routes/friends.ts'
import { memoryUnfurlCache } from '../src/unfurl/index.ts'
import { jsonRes, mockFetch, mockLookup } from './unfurl/helpers.ts'

const BUILT = new Set(['/u/:handle', '/handles/claim', '/friends', '/places', '/push/register', '/reports', '/unfurl', '/checkins', '/nearby', '/pokes', '/world', '/me/starter', '/me/first-friend', '/me/local'])
const fakeAuth: TokenVerifier = {
  async verifyIdToken(token) {
    if (token.startsWith('good-')) return { uid: token.slice(5) }
    throw new Error('bad token')
  },
}
const quiet = () => {}
const app = createApp({ version: 'test', auth: fakeAuth, log: quiet })

async function expectError(res: Response, status: number, code: string) {
  expect(res.status).toBe(status)
  const body = await res.json()
  expect(ApiError.safeParse(body).success, JSON.stringify(body)).toBe(true)
  expect((body as ApiError).error.code).toBe(code)
  return body as ApiError
}
const post = (path: string, body: unknown, token?: string) =>
  app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

describe('api routes', () => {
  for (const path of ['/healthz', '/health']) {
    it(`${path} is 200`, async () => {
      const res = await app.request(path)
      expect(res.status).toBe(200)
      expect(HealthRes.safeParse(await res.json()).success).toBe(true)
    })
  }
  it('createApp still takes a bare version string', async () => {
    const res = await createApp('v9').request('/healthz')
    expect(((await res.json()) as { version: string }).version).toBe('v9')
  })
  for (const r of API_ROUTES.filter((x) => x.path !== '/healthz' && !BUILT.has(x.path))) {
    it(`${r.method} ${r.path} returns 501 in the shared error format`, async () => {
      const res = await app.request(r.path, { method: r.method, body: r.method === 'POST' ? '{}' : undefined })
      await expectError(res, 501, 'not_implemented')
    })
  }
  it('GET /world is 401 without a token, and with a bad one', async () => {
    await expectError(await app.request('/world'), 401, 'unauthenticated')
    await expectError(await app.request('/world', { headers: { authorization: 'Bearer garbage' } }), 401, 'unauthenticated')
  })
  for (const r of API_ROUTES.filter((x) => x.auth && BUILT.has(x.path) && x.method === 'POST')) {
    it(`${r.method} ${r.path} is 401 without a token, and with a bad one`, async () => {
      await expectError(await post(r.path, {}), 401, 'unauthenticated')
      await expectError(await post(r.path, {}, 'garbage'), 401, 'unauthenticated')
      const res = await app.request(r.path, { method: 'POST', headers: { authorization: 'Basic abc' }, body: '{}' })
      await expectError(res, 401, 'unauthenticated')
    })
    it(`${r.method} ${r.path} is 400 bad_request for an invalid body, with details`, async () => {
      const bad = await expectError(await post(r.path, { nope: 1 }, 'good-u1'), 400, 'bad_request')
      expect(Array.isArray(bad.error.details)).toBe(true)
      await expectError(await post(r.path, 'not json', 'good-u1'), 400, 'bad_request')
    })
  }
  it('GET /u/:handle is 400 for a malformed handle', async () => {
    await expectError(await app.request('/u/no!'), 400, 'bad_request')
  })
  it('routes also answer under /api', async () => {
    expect((await app.request('/api/healthz')).status).toBe(200)
    await expectError(await post('/api/friends', {}), 401, 'unauthenticated')
  })
  it('unknown routes are 404 in the shared format', async () => {
    await expectError(await app.request('/nope'), 404, 'not_found')
  })
  it('openapi.json lists every route', async () => {
    const doc = (await (await app.request('/openapi.json')).json()) as { paths: Record<string, Record<string, unknown>> }
    for (const r of API_ROUTES) {
      const p = r.path.replace(/:(\w+)/g, '{$1}')
      expect(doc.paths[p]?.[r.method.toLowerCase()], `${r.method} ${r.path}`).toBeDefined()
    }
  })
})

describe('rate limiting', () => {
  it('gives each uid its own bucket and answers 429 rate_limited with Retry-After', async () => {
    const small = createApp({ auth: fakeAuth, log: quiet, rateLimit: { capacity: 2, refillPerSec: 0.5 } })
    const call = (uid: string) =>
      small.request('/friends', { method: 'POST', headers: { authorization: `Bearer good-${uid}` }, body: '{}' })
    expect((await call('a')).status).toBe(400)
    expect((await call('a')).status).toBe(400)
    const limited = await call('a')
    const body = await expectError(limited, 429, 'rate_limited')
    expect(limited.headers.get('retry-after')).toBe('2')
    expect(body.error.details).toEqual({ retryAfterSec: 2 })
    expect((await call('b')).status).toBe(400)
  })
  it('limits public routes by IP', async () => {
    const small = createApp({ auth: fakeAuth, log: quiet, rateLimit: { capacity: 1, refillPerSec: 1 } })
    const call = (ip: string) => small.request('/u/!!', { headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` } })
    expect((await call('1.1.1.1')).status).toBe(400)
    await expectError(await call('1.1.1.1'), 429, 'rate_limited')
    expect((await call('2.2.2.2')).status).toBe(400)
  })
  it('refills over time and sweeps full buckets', () => {
    let t = 0
    const rl = new RateLimiter({ capacity: 2, refillPerSec: 1 }, () => t)
    expect(rl.take('k')).toBe(0)
    expect(rl.take('k')).toBe(0)
    expect(rl.take('k')).toBe(1)
    t = 1000
    expect(rl.take('k')).toBe(0)
    expect(rl.size).toBe(1)
    t = 10_000
    rl.sweep()
    expect(rl.size).toBe(0)
  })
  it('bounds memory by sweeping when there are many callers', () => {
    let t = 0
    const rl = new RateLimiter({ capacity: 5, refillPerSec: 1 }, () => t)
    for (let i = 0; i < 10_001; i++) rl.take(`k${i}`)
    t = 60_000
    rl.take('last')
    expect(rl.size).toBeLessThan(10)
  })
})

describe('logs', () => {
  it('writes one structured line per request, with Cloud Logging fields', async () => {
    const lines: LogEntry[] = []
    const logged = createApp({ auth: fakeAuth, log: (e) => lines.push(e) })
    process.env.GOOGLE_CLOUD_PROJECT = 'demo-8bitwcs'
    await logged.request('/friends', {
      method: 'POST',
      headers: { authorization: 'Bearer good-u9', 'x-cloud-trace-context': 'abc123/1;o=1', 'user-agent': 'vitest' },
      body: '{}',
    })
    delete process.env.GOOGLE_CLOUD_PROJECT
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({
      severity: 'WARNING',
      message: 'POST /friends 400',
      uid: 'u9',
      httpRequest: { requestMethod: 'POST', requestUrl: '/friends', status: 400, userAgent: 'vitest' },
      'logging.googleapis.com/trace': 'projects/demo-8bitwcs/traces/abc123',
    })
    expect(String((lines[0].httpRequest as { latency: string }).latency)).toMatch(/^\d+\.\d{3}s$/)
    await logged.request('/healthz')
    expect(lines[1]).toMatchObject({ severity: 'INFO' })
  })
  it('turns unexpected errors into 500 internal and logs them at ERROR', async () => {
    const lines: LogEntry[] = []
    const broken = createApp({
      auth: fakeAuth,
      log: (e) => lines.push(e),
      db: new Proxy({}, { get: () => () => { throw new Error('db down') } }) as never,
    })
    await expectError(await broken.request('/u/maya'), 500, 'internal')
    expect(lines.map((l) => l.severity)).toEqual(['ERROR', 'ERROR'])
    expect(lines[0].message).toBe('db down')
  })
})

describe('dance-card codes', () => {
  it('reads a handle in any case, with an @, or from a /u/ link', () => {
    expect(handleFromCode('MAYA')).toBe('maya')
    expect(handleFromCode(' @Maya ')).toBe('maya')
    expect(handleFromCode('https://8bitwcs.com/u/maya?x=1')).toBe('maya')
  })
})

describe('POST /unfurl, mounted in the api (WS-INT)', () => {
  const url = 'https://www.youtube.com/watch?v=aB3dE5fG7hJ'
  const setup = () => {
    const f = mockFetch()
    const fetch: typeof f.fetch = async (u, init) =>
      u.startsWith('https://www.youtube.com/oembed')
        ? jsonRes(JSON.stringify({ title: 'Anchor demo', thumbnail_url: 'https://i.ytimg.com/vi/aB3dE5fG7hJ/hqdefault.jpg' }))
        : f.fetch(u, init)
    const cache = memoryUnfurlCache()
    const app = createApp({
      auth: fakeAuth, log: quiet,
      unfurl: { fetch, cache, lookup: mockLookup(), now: () => new Date('2026-12-14T12:00:00.000Z') },
    })
    return { app, calls: f.calls, cache }
  }
  it('is 401 without a token', async () => {
    const { app } = setup()
    const res = await app.request('/unfurl', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) })
    await expectError(res, 401, 'unauthenticated')
  })
  it('returns an UnfurlResult with a token and a mock fetch, also under /api', async () => {
    const { app, cache } = setup()
    for (const path of ['/unfurl', '/api/unfurl']) {
      const res = await app.request(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer good-u1' },
        body: JSON.stringify({ url }),
      })
      expect(res.status).toBe(200)
      const body = UnfurlResult.parse(await res.json())
      expect(body).toMatchObject({ provider: 'youtube', type: 'video', title: 'Anchor demo' })
    }
    expect(cache.store.size).toBe(1)
  })
})
