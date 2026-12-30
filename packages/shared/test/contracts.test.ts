import { describe, expect, it } from 'vitest'
import { API_ROUTES, ApiError, COLLECTIONS, SEED, UserDoc, CircuitDoc } from '../src/index.ts'

describe('seed fixtures', () => {
  for (const [name, { schema }] of Object.entries(COLLECTIONS)) {
    it(`every ${name} document parses`, () => {
      const docs = (SEED as unknown as Record<string, Record<string, unknown>>)[name]
      expect(docs, `SEED.${name} exists`).toBeTypeOf('object')
      for (const [id, doc] of Object.entries(docs)) {
        const r = schema.safeParse(doc)
        expect(r.success, `${name}/${id}: ${r.error?.message}`).toBe(true)
      }
    })
  }

  it('seeds a non-empty world for the main collections', () => {
    for (const k of ['users', 'friendships', 'events', 'items', 'circuits', 'library', 'days', 'stats', 'leaderboards'] as const) {
      expect(Object.keys(SEED[k]).length, k).toBeGreaterThan(0)
    }
  })

  it('handles point at the right users', () => {
    for (const [h, { uid }] of Object.entries(SEED.handles)) expect(SEED.users[uid].handle).toBe(h)
  })

  it('friendship ids are the sorted pair', () => {
    for (const [id, f] of Object.entries(SEED.friendships)) {
      expect(f.a < f.b).toBe(true)
      expect(id).toBe(`${f.a}_${f.b}`)
    }
  })
})

describe('schemas reject bad documents', () => {
  const good = SEED.users.u_me
  it('a catchphrase over 40 characters', () => {
    expect(UserDoc.safeParse({ ...good, catchphrase: 'x'.repeat(41) }).success).toBe(false)
  })
  it('an unknown field', () => {
    expect(UserDoc.safeParse({ ...good, isAdmin: true }).success).toBe(false)
  })
  it('a wrong type', () => {
    expect(UserDoc.safeParse({ ...good, role: 'captain' }).success).toBe(false)
  })
  it('a collection whose total is not the sum of its steps', () => {
    expect(CircuitDoc.safeParse({ ...SEED.circuits.ci_rio_warmup, totalSec: 1 }).success).toBe(false)
  })
})

describe('API contract', () => {
  it('lists the routes from TECH_DESIGN section 4', () => {
    const got = API_ROUTES.map((r) => `${r.method} ${r.path}`).sort()
    expect(got).toEqual(
      [
        'GET /healthz', 'GET /u/:handle', 'POST /handles/claim', 'POST /friends', 'POST /places', 'POST /checkins',
        'POST /nearby', 'GET /nearby', 'POST /push/register', 'POST /reports', 'POST /bugs', 'POST /shares', 'DELETE /shares/:id', 'GET /song', 'GET /world',
        'POST /me/starter', 'POST /me/first-friend', 'POST /me/local', 'GET /me/keys', 'POST /me/keys', 'DELETE /me/keys/:id',
      ].sort(),
    )
  })
  it('the error shape parses', () => {
    expect(ApiError.safeParse({ error: { code: 'not_implemented', message: 'later' } }).success).toBe(true)
    expect(ApiError.safeParse({ error: { code: 'nope', message: 'x' } }).success).toBe(false)
  })
})
