// GET /world against the emulator: the roads among you and your friends.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SEED, WorldEdgesRes, friendshipId } from '@8bit/shared'
import { call, dancer, expectError, harness, hasEmulator, type Harness } from './emu.ts'

type D = Awaited<ReturnType<typeof dancer>>

describe.skipIf(!hasEmulator)('GET /world (emulator)', () => {
  let h: Harness
  let me: D, f1: D, f2: D, f3: D, f4: D, stranger: D, loner: D
  const befriend = (x: D, y: D) => {
    const [a, b] = x.uid < y.uid ? [x.uid, y.uid] : [y.uid, x.uid]
    return h.db.doc(`friendships/${friendshipId(a, b)}`).set({ a, b, via: 'qr', createdAt: SEED.now })
  }
  const pair = (x: D, y: D) => (x.uid < y.uid ? { from: x.uid, to: y.uid } : { from: y.uid, to: x.uid })
  const sorted = (es: { from: string; to: string }[]) =>
    [...es].sort((p, q) => p.from.localeCompare(q.from) || p.to.localeCompare(q.to))

  beforeAll(async () => {
    h = harness()
    ;[me, f1, f2, f3, f4, stranger, loner] = await Promise.all(Array.from({ length: 7 }, () => dancer(h)))
    await Promise.all([
      befriend(me, f1), befriend(me, f2), befriend(me, f3), befriend(me, f4),
      befriend(f1, f2), befriend(f1, f3), befriend(f2, f4), befriend(f2, stranger), befriend(stranger, loner),
    ])
    // I blocked f3 (the friendship is still there, as if written before the block); f4 blocked me.
    await h.db.doc(`users/${me.uid}/blocks/${f3.uid}`).set({ createdAt: SEED.now })
    await h.db.doc(`users/${f4.uid}/blocks/${me.uid}`).set({ createdAt: SEED.now })
  })
  afterAll(async () => {
    await h?.close()
  })

  it('returns friendships among me and my friends only, leaving out blocked users both ways', async () => {
    const res = await call(h, 'GET', '/world', { token: me.idToken })
    expect(res.status).toBe(200)
    const body = WorldEdgesRes.parse(await res.json())
    expect(body.edges).toEqual(sorted([pair(me, f1), pair(me, f2), pair(f1, f2)]))
  })

  it('is the same edges seen from a friend, within their own world', async () => {
    const body = WorldEdgesRes.parse(await (await call(h, 'GET', '/world', { token: f1.idToken })).json())
    // f1's friends: me, f2, f3. f4 and the stranger are not f1's friends.
    expect(body.edges).toEqual(sorted([pair(me, f1), pair(me, f2), pair(me, f3), pair(f1, f2), pair(f1, f3)]))
  })

  it('is empty for someone with no friends, and answers under /api', async () => {
    const solo = await dancer(h)
    const res = await call(h, 'GET', '/api/world', { token: solo.idToken })
    expect(WorldEdgesRes.parse(await res.json())).toEqual({ edges: [] })
  })

  it('works past 30 friends (chunked queries)', async () => {
    const hub = await dancer(h)
    const many = await Promise.all(Array.from({ length: 33 }, () => dancer(h)))
    await Promise.all(many.map((m) => befriend(hub, m)))
    await befriend(many[0], many[32])
    const body = WorldEdgesRes.parse(await (await call(h, 'GET', '/world', { token: hub.idToken })).json())
    expect(body.edges).toHaveLength(34)
    expect(body.edges).toContainEqual(pair(many[0], many[32]))
  })

  it('is 401 without a token', async () => {
    await expectError(await call(h, 'GET', '/world'), 401, 'unauthenticated')
  })
})
