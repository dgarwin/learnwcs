import { describe, expect, it } from 'vitest'
import { API_ROUTES, ApiError, HealthRes } from '@8bit/shared'
import { createApp } from '../src/app.ts'

const app = createApp('test')

describe('api route stubs', () => {
  it('healthz is 200', async () => {
    const res = await app.request('/healthz')
    expect(res.status).toBe(200)
    expect(HealthRes.safeParse(await res.json()).success).toBe(true)
  })
  for (const r of API_ROUTES.filter((x) => x.path !== '/healthz')) {
    it(`${r.method} ${r.path} returns 501 in the shared error format`, async () => {
      const res = await app.request(r.path.replace(':handle', 'maya'), { method: r.method, body: r.method === 'POST' ? '{}' : undefined })
      expect(res.status).toBe(501)
      const body = (await res.json()) as { error: { code: string } }
      expect(ApiError.safeParse(body).success).toBe(true)
      expect(body.error.code).toBe('not_implemented')
    })
  }
  it('routes also answer under /api', async () => {
    expect((await app.request('/api/healthz')).status).toBe(200)
    expect((await app.request('/api/friends', { method: 'POST', body: '{}' })).status).toBe(501)
  })
  it('unknown routes are 404 in the shared format', async () => {
    const res = await app.request('/nope')
    expect(res.status).toBe(404)
    expect(ApiError.safeParse(await res.json()).success).toBe(true)
  })
  it('openapi.json lists every route', async () => {
    const doc = (await (await app.request("/openapi.json")).json()) as { paths: Record<string, Record<string, unknown>> }
    for (const r of API_ROUTES) {
      const p = r.path.replace(/:(\w+)/g, '{$1}')
      expect(doc.paths[p]?.[r.method.toLowerCase()], `${r.method} ${r.path}`).toBeDefined()
    }
  })
})
