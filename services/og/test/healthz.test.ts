import { describe, expect, it } from 'vitest'
import { HealthRes } from '@8bit/shared'
import { createApp } from '../src/app.ts'

const app = createApp('test')

describe('og healthz', () => {
  for (const path of ['/healthz', '/og/healthz']) {
    it(`${path} is 200 with the shared health shape`, async () => {
      const res = await app.request(path)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(HealthRes.safeParse(body).success).toBe(true)
      expect(body).toEqual({ ok: true, service: 'og', version: 'test' })
    })
  }

  it('unknown routes are 404', async () => {
    const res = await app.request('/nope')
    expect(res.status).toBe(404)
  })
})
