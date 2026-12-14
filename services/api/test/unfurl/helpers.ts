// Test doubles for /unfurl: a scripted fetch that records every call, a fake
// DNS, an in-memory cache, and a parent app whose "auth" sets the uid.
import { readFileSync } from 'node:fs'
import { Hono } from 'hono'
import { createUnfurlRoute, memoryUnfurlCache, type FetchLike, type Lookup, type UnfurlDeps } from '../../src/unfurl/index.ts'

export const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url))

export type Reply = Response | ((init: Parameters<FetchLike>[1]) => Response | Promise<Response>)

export const html = (body: string | Uint8Array, init: ResponseInit = {}) =>
  new Response(body as ConstructorParameters<typeof Response>[0], { status: 200, ...init, headers: { 'content-type': 'text/html; charset=utf-8', ...(init.headers as Record<string, string>) } })
export const jsonRes = (body: string | Uint8Array, status = 200) =>
  new Response(body as ConstructorParameters<typeof Response>[0], { status, headers: { 'content-type': 'application/json' } })
export const redirect = (location: string, status = 302) => new Response(null, { status, headers: { location } })

/** A fetch that answers from `routes` (exact URL → reply) and 404s anything else. `calls` lists every URL fetched. */
export function mockFetch(routes: Record<string, Reply> = {}) {
  const calls: string[] = []
  const fetch: FetchLike = async (url, init) => {
    calls.push(url)
    const r = routes[url]
    if (!r) return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } })
    return typeof r === 'function' ? r(init) : r.clone()
  }
  return { fetch, calls }
}

export const PUBLIC_IP = '93.184.216.34'

/** Every host resolves to a public address unless listed in `map`. */
export function mockLookup(map: Record<string, string | string[]> = {}): Lookup & { calls: string[] } {
  const calls: string[] = []
  const fn = (async (host: string) => {
    calls.push(host)
    const v = map[host] ?? PUBLIC_IP
    return (Array.isArray(v) ? v : [v]).map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))
  }) as Lookup & { calls: string[] }
  fn.calls = calls
  return fn
}

export const NOW = new Date('2026-12-14T12:00:00.000Z')

export function setup(routes: Record<string, Reply> = {}, extra: Partial<UnfurlDeps> = {}) {
  const f = mockFetch(routes)
  const cache = memoryUnfurlCache()
  const lookup = mockLookup()
  const deps: UnfurlDeps = { fetch: f.fetch, cache, now: () => NOW, lookup, ...extra }
  const app = new Hono<{ Variables: { uid?: string } }>()
  app.use('*', async (c, next) => {
    if (c.req.header('authorization') === 'Bearer good') c.set('uid', 'u_test')
    await next()
  })
  app.route('/', createUnfurlRoute(deps))
  const post = (body: unknown, auth = true) =>
    app.request('/unfurl', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer good' } : {}) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  return { app, post, calls: f.calls, cache, lookup, deps }
}

export const ytOembed = (url: string) => `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
export const spOembed = (url: string) => `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`
