// Personal keys (/me/keys) and the MCP server (/mcp) against the emulators:
// an assistant signs in with a key, lists tools, reads the library, adds a
// drill and a collection, logs practice (with how it felt), finds a Discover
// drill and saves it, and can't touch someone else's drill.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ApiKeysRes, MakeApiKeyRes } from '@8bit/shared'
import type { ItemDoc } from '@8bit/shared'
import { hashKey } from '../src/routes/keys.ts'
import { call, dancer, expectError, harness, hasEmulator, rand, type Harness } from './emu.ts'

describe.skipIf(!hasEmulator)('personal keys and MCP (emulator)', () => {
  let h: Harness
  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    await h?.close()
  })

  let n = 0
  const rpc = (key: string | null, method: string, params?: unknown, how: 'header' | 'query' = 'header') =>
    h.app.request(how === 'query' && key ? `/api/mcp?key=${encodeURIComponent(key)}` : '/api/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(key && how === 'header' ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, ...(params === undefined ? {} : { params }) }),
    })
  async function tool(key: string, name: string, args: unknown = {}) {
    const res = await rpc(key, 'tools/call', { name, arguments: args })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { result: { isError?: boolean; content: { text: string }[]; structuredContent?: Record<string, unknown> } }
    return body.result
  }
  async function makeKey(token: string, name = 'Claude') {
    const res = await call(h, 'POST', '/api/me/keys', { token, body: { name } })
    expect(res.status).toBe(200)
    return MakeApiKeyRes.parse(await res.json())
  }

  it('a key is shown once, listed by name and hint (never the key), and revoked', async () => {
    const me = await dancer(h)
    const made = await makeKey(me.idToken)
    expect(made.key).toMatch(/^wcs_[A-Za-z0-9_-]{32}$/)
    expect(made.info.id).toBe(hashKey(made.key))
    expect(made.info.hint).toBe(made.key.slice(-4))
    // Stored by hash: the key itself isn't anywhere.
    const stored = await h.db.doc(`apiKeys/${made.info.id}`).get()
    expect(stored.get('uid')).toBe(me.uid)
    expect(JSON.stringify(stored.data())).not.toContain(made.key)

    const list = ApiKeysRes.parse(await (await call(h, 'GET', '/api/me/keys', { token: me.idToken })).json())
    expect(list.keys.map((k) => k.name)).toEqual(['Claude'])
    expect(JSON.stringify(list)).not.toContain(made.key)

    // Someone else can't revoke it.
    const other = await dancer(h)
    await expectError(await call(h, 'DELETE', `/api/me/keys/${made.info.id}`, { token: other.idToken }), 404, 'not_found')
    expect((await rpc(made.key, 'ping')).status).toBe(200)

    expect((await call(h, 'DELETE', `/api/me/keys/${made.info.id}`, { token: me.idToken })).status).toBe(200)
    expect((await rpc(made.key, 'ping')).status).toBe(401)
  })

  it('needs a valid key: none, a wrong one, or a Firebase token are refused with 401', async () => {
    const me = await dancer(h)
    for (const key of [null, 'wcs_nope', me.idToken]) {
      const res = await rpc(key, 'tools/list')
      expect(res.status).toBe(401)
      expect(res.headers.get('www-authenticate')).toContain('Bearer')
    }
  })

  it('speaks MCP: initialize, tools/list, and answers notifications with 202', async () => {
    const me = await dancer(h)
    const { key } = await makeKey(me.idToken)
    const init = (await (await rpc(key, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })).json()) as { result: { protocolVersion: string; serverInfo: { name: string }; capabilities: { tools?: unknown } } }
    expect(init.result.protocolVersion).toBe('2025-06-18')
    expect(init.result.serverInfo.name).toBe('train-wcs')
    expect(init.result.capabilities.tools).toBeTruthy()
    const note = await h.app.request('/api/mcp', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    })
    expect(note.status).toBe(202)
    const list = (await (await rpc(key, 'tools/list')).json()) as { result: { tools: { name: string }[] } }
    expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual([
      'get_library', 'get_drill', 'get_collection', 'get_practice_history', 'add_drill', 'update_drill',
      'add_collection', 'log_practice', 'search_discover', 'save_to_library',
    ])
    // The key in the URL works too (for clients that only take a URL).
    expect((await rpc(key, 'ping', undefined, 'query')).status).toBe(200)
    expect(((await (await rpc(key, 'nope/what')).json()) as { error: { code: number } }).error.code).toBe(-32601)
  })

  it('adds a drill and a collection, logs practice with how it felt, and reads it all back', async () => {
    const me = await dancer(h)
    const { key } = await makeKey(me.idToken)
    const tag = rand(6)
    // Someone else's public drill, to use alongside your own.
    const other = await dancer(h)
    const shared = `it_s_${tag}`
    await h.db.doc(`items/${shared}`).set({ owner: { kind: 'user', id: other.uid }, type: 'drill', title: 'Anchor triple, 8 counts', tags: [], inStudio: true, visibility: 'public', createdAt: new Date().toISOString() })
    const added = await tool(key, 'add_drill', {
      title: `Anchor ${tag}`, objective: 'Settle on 5 and 6', instructions: 'Triple in place.', link: 'https://youtu.be/TESTVIDEO01', tags: ['#Anchor Work'], minutes: 3,
    })
    expect(added.isError).toBeUndefined()
    const drill = (added.structuredContent as { added: { id: string; tags: string[]; visibility: string } }).added
    expect(drill.tags).toEqual(['anchor-work'])
    expect(drill.visibility).toBe('private')
    expect((await h.db.doc(`users/${me.uid}/library/${drill.id}`).get()).exists).toBe(true)
    const doc = (await h.db.doc(`items/${drill.id}`).get()).data() as ItemDoc
    expect(doc).toMatchObject({ owner: { kind: 'user', id: me.uid }, text: 'Triple in place.', durationSec: 180, url: 'https://youtu.be/TESTVIDEO01' })

    const edited = await tool(key, 'update_drill', { id: drill.id, objective: '', minutes: 2 })
    expect((edited.structuredContent as { updated: { minutes: number; objective?: string } }).updated).toMatchObject({ minutes: 2 })
    expect((await h.db.doc(`items/${drill.id}`).get()).get('objective')).toBeUndefined()

    const col = await tool(key, 'add_collection', { name: `Warm-up ${tag}`, drills: [{ id: drill.id }, { id: shared, minutes: 1 }] })
    expect(col.isError, col.content[0].text).toBeUndefined()
    const c = (col.structuredContent as { added: { id: string; total_minutes: number; drills: { title: string }[] } }).added
    expect(c.total_minutes).toBe(3)
    expect(c.drills.map((d) => d.title)).toEqual([`Anchor ${tag}`, 'Anchor triple, 8 counts'])

    const lib = (await tool(key, 'get_library')).structuredContent as { drills: { id: string }[]; collections: { id: string }[] }
    expect(lib.drills.map((d) => d.id)).toContain(drill.id)
    expect(lib.collections.map((x) => x.id)).toContain(c.id)

    const logged = await tool(key, 'log_practice', { drills: [{ id: drill.id, felt: 'hard' }, { id: shared, felt: 'just right' }], minutes: 15, note: 'Anchors', timezone: 'America/New_York' })
    expect(logged.isError, logged.content[0].text).toBeUndefined()
    const sessions = await h.db.collection(`users/${me.uid}/sessions`).get()
    expect(sessions.size).toBe(1)
    expect(sessions.docs[0].data()).toMatchObject({ kind: 'log', seconds: 900, note: 'Anchors', tz: 'America/New_York', items: [drill.id, shared] })
    expect((await h.db.doc(`users/${me.uid}/assessments/${drill.id}`).get()).get('rating')).toBe('hard')
    expect((await h.db.doc(`users/${me.uid}/assessments/${shared}`).get()).get('rating')).toBe('right')

    const hist = (await tool(key, 'get_practice_history', { days: 7 })).structuredContent as { sessions: { note: string; drills: { title: string }[] }[]; drill_ratings: { id: string; last_felt: string }[] }
    expect(hist.sessions[0]).toMatchObject({ note: 'Anchors', drills: [{ title: `Anchor ${tag}` }, { title: 'Anchor triple, 8 counts' }] })
    expect(hist.drill_ratings.find((r) => r.id === drill.id)?.last_felt).toBe('hard')
    const one = (await tool(key, 'get_drill', { id: drill.id })).structuredContent as { last_felt: string; ratings: unknown[]; notes?: unknown }
    expect(one.last_felt).toBe('hard')
    expect(one.ratings).toHaveLength(1)
    expect(one.notes).toBeUndefined()
    // What you wrote about it comes back with it.
    const note = { at: '2026-12-14T18:00:00.000Z', text: 'Rushed the 6' }
    await h.db.doc(`users/${me.uid}/drillNotes/${drill.id}`).set({ notes: [note] })
    expect(((await tool(key, 'get_drill', { id: drill.id })).structuredContent as { notes: unknown }).notes).toEqual([note])
  })

  it('finds Discover drills and saves one; can’t edit or read others’ private drills; bad input is a tool error', async () => {
    const me = await dancer(h)
    const other = await dancer(h, { displayName: 'Ola' })
    const { key } = await makeKey(me.idToken)
    const tag = rand(8)
    const base = { owner: { kind: 'user' as const, id: other.uid }, type: 'drill' as const, tags: ['footwork', 'locomotion'], url: 'https://www.youtube.com/watch?v=abcdefghijk', provider: 'youtube' as const, text: 'Walk forward on 1 and 2 along the slot, small steps under your body, knees soft, and let your weight roll through.', inStudio: true, createdAt: new Date().toISOString() }
    await h.db.doc(`items/it_d_${tag}`).set({ ...base, title: `Listed ${tag}`, visibility: 'public', discover: true, ownerName: 'Ola' })
    await h.db.doc(`items/it_p_${tag}`).set({ ...base, title: `Secret ${tag}`, visibility: 'private' })

    const found = (await tool(key, 'search_discover', { query: tag, kind: 'drills' })).structuredContent as { drills: { id: string; owner: string }[] }
    expect(found.drills.map((d) => d.id)).toEqual([`it_d_${tag}`])
    expect(found.drills[0].owner).toBe('Ola')
    const saved = await tool(key, 'save_to_library', { id: `it_d_${tag}` })
    expect(saved.structuredContent).toMatchObject({ saved: true })
    expect((await h.db.doc(`users/${me.uid}/library/it_d_${tag}`).get()).exists).toBe(true)

    for (const [name, args] of [
      ['get_drill', { id: `it_p_${tag}` }],
      ['update_drill', { id: `it_d_${tag}`, title: 'Mine now' }],
      ['save_to_library', { id: `it_p_${tag}` }],
      ['log_practice', { drills: [{ id: `it_p_${tag}` }], minutes: 5 }],
      ['add_drill', { title: '' }],
      ['add_drill', { title: 'X', link: 'not a link' }],
    ] as const) {
      const r = await tool(key, name, args)
      expect(r.isError, `${name} ${JSON.stringify(args)}`).toBe(true)
    }
    expect((await h.db.doc(`items/it_d_${tag}`).get()).get('title')).toBe(`Listed ${tag}`)
  })

  it('a deleted dancer’s key stops working, and deleting the account removes its keys', async () => {
    const me = await dancer(h)
    const { key, info } = await makeKey(me.idToken)
    expect((await call(h, 'DELETE', '/api/account', { token: me.idToken })).status).toBe(200)
    expect((await h.db.doc(`apiKeys/${info.id}`).get()).exists).toBe(false)
    expect((await rpc(key, 'ping')).status).toBe(401)
  })
})
