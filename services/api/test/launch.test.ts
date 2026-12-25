// WS-LAUNCH unit tests (no emulator): App Check in production mode, the admin
// claim, auth on the new routes, and rate limits on a few routes.
import { describe, expect, it } from 'vitest'
import { ApiError } from '@8bit/shared'
import { createApp } from '../src/app.ts'
import type { AppCheckVerifier, TokenVerifier } from '../src/deps.ts'
import { appCheckRequired, APP_CHECK_HEADER } from '../src/routes/appcheck.ts'

const fakeAuth: TokenVerifier = {
  async verifyIdToken(token) {
    if (token === 'admin-ada') return { uid: 'ada', admin: true } as { uid: string }
    if (token.startsWith('good-')) return { uid: token.slice(5) }
    throw new Error('bad token')
  },
}
const validAppCheck: AppCheckVerifier = {
  async verifyToken(token) {
    if (token === 'valid-app-check') return { appId: '1:123:web:abc', token: {} }
    throw new Error('invalid App Check token')
  },
}
const quiet = () => {}

async function expectError(res: Response, status: number, code: string) {
  const body = (await res.json()) as unknown
  expect(res.status, JSON.stringify(body)).toBe(status)
  expect(ApiError.safeParse(body).success, JSON.stringify(body)).toBe(true)
  expect((body as ApiError).error.code).toBe(code)
}

describe('App Check (production mode)', () => {
  const prod = createApp({ version: 't', auth: fakeAuth, log: quiet, requireAppCheck: true, appCheck: validAppCheck })

  it('is on only when REQUIRE_APP_CHECK=true', () => {
    expect(appCheckRequired({ REQUIRE_APP_CHECK: 'true' })).toBe(true)
    expect(appCheckRequired({})).toBe(false)
    expect(appCheckRequired({ REQUIRE_APP_CHECK: 'false' })).toBe(false)
    expect(appCheckRequired({ REQUIRE_APP_CHECK: '1' })).toBe(false)
  })
  it('refuses a request without a token, before anything else (even auth)', async () => {
    await expectError(await prod.request('/world', { headers: { authorization: 'Bearer good-amy' } }), 401, 'unauthenticated')
    await expectError(await prod.request('/api/u/maya'), 401, 'unauthenticated')
    await expectError(await prod.request('/blocks', { headers: { authorization: 'Bearer good-amy' } }), 401, 'unauthenticated')
  })
  it('refuses an invalid token', async () => {
    const res = await prod.request('/u/x', { headers: { [APP_CHECK_HEADER]: 'forged' } })
    await expectError(res, 401, 'unauthenticated')
    const again = await prod.request('/u/x', { headers: { [APP_CHECK_HEADER]: 'forged' } })
    expect(((await again.json()) as ApiError).error.message).toMatch(/App Check/)
  })
  it('accepts a valid (mocked) token and goes on to the route', async () => {
    // A malformed handle is answered without touching Firestore: 400 means App Check let it through.
    const res = await prod.request('/u/X!', { headers: { [APP_CHECK_HEADER]: 'valid-app-check' } })
    await expectError(res, 400, 'bad_request')
    const unauth = await prod.request('/world', { headers: { [APP_CHECK_HEADER]: 'valid-app-check' } })
    await expectError(unauth, 401, 'unauthenticated') // now it is the sign-in that is missing
  })
  it('leaves health checks and the OpenAPI document open', async () => {
    expect((await prod.request('/healthz')).status).toBe(200)
    expect((await prod.request('/api/healthz')).status).toBe(200)
    expect((await prod.request('/health')).status).toBe(200)
    expect((await prod.request('/openapi.json')).status).toBe(200)
  })
  it('is off by default (dev, emulator and tests)', async () => {
    const dev = createApp({ version: 't', auth: fakeAuth, log: quiet, appCheck: { verifyToken: () => Promise.reject(new Error('never')) } })
    await expectError(await dev.request('/u/X!'), 400, 'bad_request')
  })
})

describe('WS-LAUNCH routes: auth', () => {
  const app = createApp({ version: 't', auth: fakeAuth, log: quiet })
  const paths: [string, string][] = [
    ['GET', '/blocks'], ['POST', '/blocks'], ['DELETE', '/blocks/u_x'], ['DELETE', '/account'],
    ['POST', '/share/ids'], ['GET', '/admin/reports'], ['POST', '/admin/reports/r1'],
  ]
  for (const [method, path] of paths) {
    it(`${method} ${path} is 401 without a token, and with a bad one`, async () => {
      await expectError(await app.request(path, { method }), 401, 'unauthenticated')
      await expectError(await app.request(path, { method, headers: { authorization: 'Bearer nope' } }), 401, 'unauthenticated')
    })
  }
  it('the admin list is 403 for a signed-in dancer without the admin claim', async () => {
    await expectError(await app.request('/admin/reports', { headers: { authorization: 'Bearer good-amy' } }), 403, 'forbidden')
    const res = await app.request('/admin/reports/r1', {
      method: 'POST', headers: { authorization: 'Bearer good-amy', 'content-type': 'application/json' }, body: '{"action":"hide"}',
    })
    await expectError(res, 403, 'forbidden')
  })
  it('an admin action needs a known action', async () => {
    const res = await app.request('/admin/reports/r1', {
      method: 'POST', headers: { authorization: 'Bearer admin-ada', 'content-type': 'application/json' }, body: '{"action":"nuke"}',
    })
    await expectError(res, 400, 'bad_request')
  })
  it('blocking checks the body and refuses yourself', async () => {
    const post = (b: unknown) => app.request('/blocks', {
      method: 'POST', headers: { authorization: 'Bearer good-amy', 'content-type': 'application/json' }, body: JSON.stringify(b),
    })
    await expectError(await post({}), 400, 'bad_request')
    await expectError(await post({ uid: 'amy', extra: 1 }), 400, 'bad_request')
    await expectError(await post({ uid: 'amy' }), 400, 'bad_request')
  })
})

describe('rate limits', () => {
  it('reports: the strict bucket stops the 11th write in a burst (429 with Retry-After)', async () => {
    const app = createApp({ version: 't', auth: fakeAuth, log: quiet })
    const send = () => app.request('/reports', {
      method: 'POST', headers: { authorization: 'Bearer good-sam', 'content-type': 'application/json' }, body: '{}',
    })
    for (let i = 0; i < 10; i++) await expectError(await send(), 400, 'bad_request')
    const res = await send()
    expect(res.headers.get('retry-after')).toBe('30')
    await expectError(res, 429, 'rate_limited')
    // Someone else still has their own bucket.
    const other = await app.request('/reports', {
      method: 'POST', headers: { authorization: 'Bearer good-ida', 'content-type': 'application/json' }, body: '{}',
    })
    await expectError(other, 400, 'bad_request')
  })
  it('blocks share the strict bucket; reading the list does not use it', async () => {
    const app = createApp({ version: 't', auth: fakeAuth, log: quiet, strictRateLimit: { capacity: 2, refillPerSec: 0.01 } })
    const h = { authorization: 'Bearer good-sam', 'content-type': 'application/json' }
    await expectError(await app.request('/blocks', { method: 'POST', headers: h, body: '{"uid":"sam"}' }), 400, 'bad_request')
    await expectError(await app.request('/reports', { method: 'POST', headers: h, body: '{}' }), 400, 'bad_request')
    await expectError(await app.request('/blocks', { method: 'POST', headers: h, body: '{"uid":"sam"}' }), 429, 'rate_limited')
  })
  it('the public profile is limited per IP', async () => {
    const app = createApp({ version: 't', auth: fakeAuth, log: quiet, rateLimit: { capacity: 3, refillPerSec: 0.1 } })
    const get = (ip: string) => app.request('/u/X!', { headers: { 'x-forwarded-for': ip } })
    for (let i = 0; i < 3; i++) await expectError(await get('203.0.113.7'), 400, 'bad_request')
    await expectError(await get('203.0.113.7'), 429, 'rate_limited')
    await expectError(await get('198.51.100.2'), 400, 'bad_request')
  })
  it('a signed-in route is limited per uid', async () => {
    const app = createApp({ version: 't', auth: fakeAuth, log: quiet, rateLimit: { capacity: 2, refillPerSec: 0.1 } })
    const post = () => app.request('/reports', { method: 'POST', headers: { authorization: 'Bearer good-sam', 'content-type': 'application/json' }, body: '{}' })
    await expectError(await post(), 400, 'bad_request')
    await expectError(await post(), 400, 'bad_request')
    await expectError(await post(), 429, 'rate_limited')
  })
})
