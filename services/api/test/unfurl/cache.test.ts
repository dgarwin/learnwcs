// Gate 1, Integrations: a second unfurl of the same URL hits the cache (no
// outbound request). Plus the Firestore adapter and the route's edges.
import { describe, expect, it, vi } from 'vitest'
import { ApiError, UnfurlCacheDoc } from '@8bit/shared'
import { cacheKey, CACHE_TTL_MS, firestoreUnfurlCache, isFresh, memoryUnfurlCache, type FirestoreLike, type UnfurlCacheEntry } from '../../src/unfurl/index.ts'
import { fixture, html, jsonRes, NOW, setup, ytOembed } from './helpers.ts'

const YT = 'https://www.youtube.com/watch?v=aB3dE5fG7hJ'

describe('unfurl cache', () => {
  it('a second unfurl of the same URL makes no outbound request', async () => {
    const t = setup({ [ytOembed(YT)]: jsonRes(fixture('youtube-video.oembed.json')) })
    const first = await (await t.post({ url: YT })).json()
    expect(t.calls).toHaveLength(1)
    const second = await (await t.post({ url: YT })).json()
    expect(t.calls).toHaveLength(1)
    expect(second).toEqual(first)
    expect(t.lookup.calls).toHaveLength(1)
  })

  it('normalising first: tracking params, fragments and share variants share one entry', async () => {
    const t = setup({ [ytOembed(YT)]: jsonRes(fixture('youtube-video.oembed.json')) })
    await t.post({ url: YT })
    for (const url of [`${YT}&si=abc`, `${YT}&utm_source=x&utm_medium=y#t=3`, 'https://youtu.be/aB3dE5fG7hJ?si=zzz', 'https://m.youtube.com/watch?v=aB3dE5fG7hJ&fbclid=1']) {
      expect((await t.post({ url })).status).toBe(200)
    }
    expect(t.calls).toHaveLength(1)
    expect([...t.cache.store.keys()]).toEqual([cacheKey(YT)])
  })

  it('generic pages are keyed without utm_* and si, but keep meaningful params', async () => {
    const page = 'https://blog.example.com/post?id=7'
    const t = setup({ [page]: html('<title>Seven</title>') })
    await t.post({ url: `${page}&utm_campaign=z&si=q` })
    await t.post({ url: `https://blog.example.com/post?utm_source=a&id=7` })
    expect(t.calls).toEqual([page])
    const other = setup({ 'https://blog.example.com/post?id=8': html('<title>Eight</title>') })
    expect(((await (await other.post({ url: 'https://blog.example.com/post?id=8' })).json()) as { title: string }).title).toBe('Eight')
  })

  it('stores schema-valid unfurlCache documents keyed by sha256(url)', async () => {
    const t = setup({ [ytOembed(YT)]: jsonRes(fixture('youtube-video.oembed.json')) })
    await t.post({ url: YT })
    const doc = t.cache.store.get(cacheKey(YT))
    expect(UnfurlCacheDoc.safeParse(doc).success).toBe(true)
    expect(doc).toMatchObject({ url: YT, fetchedAt: NOW.toISOString() })
    expect(cacheKey(YT)).toMatch(/^[0-9a-f]{64}$/)
  })

  it('an entry older than 7 days is refetched', async () => {
    let now = NOW
    const t = setup({ [ytOembed(YT)]: jsonRes(fixture('youtube-video.oembed.json')) }, { now: () => now })
    await t.post({ url: YT })
    now = new Date(NOW.getTime() + CACHE_TTL_MS - 1000)
    await t.post({ url: YT })
    expect(t.calls).toHaveLength(1)
    now = new Date(NOW.getTime() + CACHE_TTL_MS + 1000)
    await t.post({ url: YT })
    expect(t.calls).toHaveLength(2)
  })

  it('a broken cache never breaks unfurl', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const cache = { get: () => Promise.reject(new Error('down')), set: () => Promise.reject(new Error('down')) }
    const t = setup({ [ytOembed(YT)]: jsonRes(fixture('youtube-video.oembed.json')) }, { cache })
    expect((await t.post({ url: YT })).status).toBe(200)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('isFresh', () => {
    const doc = { url: YT, fetchedAt: NOW.toISOString(), result: {} } as unknown as UnfurlCacheEntry
    expect(isFresh(doc, NOW)).toBe(true)
    expect(isFresh({ ...doc, fetchedAt: 'garbage' }, NOW)).toBe(false)
    expect(isFresh(doc, new Date(NOW.getTime() - 3600_000))).toBe(false) // from the future
  })
})

describe('firestoreUnfurlCache', () => {
  function fakeDb() {
    const docs = new Map<string, Record<string, unknown>>()
    const paths: string[] = []
    const db: FirestoreLike = {
      collection: (c) => ({
        doc: (id) => ({
          get: async () => {
            paths.push(`${c}/${id}`)
            const d = docs.get(`${c}/${id}`)
            return { exists: d !== undefined, data: () => d }
          },
          set: async (data) => {
            docs.set(`${c}/${id}`, data)
          },
        }),
      }),
    }
    return { db, docs, paths }
  }
  const result = { provider: 'web' as const, type: 'note' as const, title: 'T', thumb: null, durationSec: null, embedUrl: null, url: 'https://a.example.com/' }

  it('writes and reads unfurlCache/{key}, honouring the 7-day TTL', async () => {
    const { db, docs, paths } = fakeDb()
    let now = NOW
    const cache = firestoreUnfurlCache(db, { now: () => now })
    const key = cacheKey(result.url)
    await cache.set(key, { url: result.url, result, fetchedAt: NOW.toISOString() })
    expect(docs.has(`unfurlCache/${key}`)).toBe(true)
    expect(await cache.get(key)).toMatchObject({ result })
    expect(paths).toEqual([`unfurlCache/${key}`])
    now = new Date(NOW.getTime() + CACHE_TTL_MS + 1)
    expect(await cache.get(key)).toBeNull()
    expect(await cache.get('missing')).toBeNull()
  })

  it('a document that fails the schema reads as a miss; writes are validated', async () => {
    const { db, docs } = fakeDb()
    const cache = firestoreUnfurlCache(db)
    docs.set('unfurlCache/bad', { url: 'nope' })
    expect(await cache.get('bad')).toBeNull()
    await expect(cache.set('x', { url: 'ftp://x', result, fetchedAt: NOW.toISOString() })).rejects.toThrow()
  })

  it('defaults to the wall clock', async () => {
    const { db } = fakeDb()
    const cache = firestoreUnfurlCache(db)
    await cache.set('k', { url: result.url, result, fetchedAt: new Date().toISOString() })
    expect(await cache.get('k')).not.toBeNull()
  })

  it('memoryUnfurlCache misses on unknown keys', async () => {
    expect(await memoryUnfurlCache().get('x')).toBeNull()
  })
})

describe('POST /unfurl: request handling', () => {
  it('needs a signed-in uid (401)', async () => {
    const res = await setup().post({ url: YT }, false)
    expect(res.status).toBe(401)
    const body = (await res.json()) as ApiError
    expect(ApiError.safeParse(body).success).toBe(true)
    expect(body.error.code).toBe('unauthenticated')
  })

  it.each([['not json'], [{}], [{ url: 'nope' }], [{ url: YT, extra: 1 }], [{ url: 42 }]])('a bad body is 400: %j', async (body) => {
    const t = setup()
    const res = await t.post(body)
    expect(res.status).toBe(400)
    expect(ApiError.safeParse(await res.json()).success).toBe(true)
    expect(t.calls).toEqual([])
  })

  it('an unexpected error is a 500 in the shared format', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const t = setup({}, { now: () => { throw new Error('clock broke') } })
    const res = await t.post({ url: YT })
    expect(res.status).toBe(500)
    expect(((await res.json()) as ApiError).error.code).toBe('internal')
    err.mockRestore()
  })

  it('uses the system resolver when no lookup is given', async () => {
    const t = setup({}, { lookup: undefined })
    // A .localhost name is refused before DNS, so this never touches the network.
    expect((await t.post({ url: 'http://x.localhost/' })).status).toBe(400)
  })
})

describe('defaultUnfurlDeps', () => {
  it('wires the pinned fetch, system DNS and the Firestore cache', async () => {
    const { defaultUnfurlDeps } = await import('../../src/unfurl/index.ts')
    const db: FirestoreLike = { collection: () => ({ doc: () => ({ get: async () => ({ exists: false, data: () => undefined }), set: async () => undefined }) }) }
    const deps = defaultUnfurlDeps(db)
    expect(typeof deps.fetch).toBe('function')
    expect(typeof deps.lookup).toBe('function')
    expect(await deps.cache.get('k')).toBeNull()
    expect(deps.now()).toBeInstanceOf(Date)
  })
})
