// The production fetch: pinned to vetted addresses. Exercised against a local
// server (no external network); the test loosens `allowAddress` to reach it.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { brotliCompressSync, deflateSync, gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createPinnedFetch, guardedFetch, systemLookup } from '../../src/unfurl/index.ts'
import { mockLookup } from './helpers.ts'

let server: Server
let port = 0

beforeAll(async () => {
  server = createServer((req, res) => {
    const page = Buffer.from('<html><head><title>Local</title></head></html>')
    switch (req.url) {
      case '/gzip':
        res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip', 'set-cookie': ['a=1', 'b=2'] })
        return res.end(gzipSync(page))
      case '/deflate':
        res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'deflate' })
        return res.end(deflateSync(page))
      case '/br':
        res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'br' })
        return res.end(brotliCompressSync(page))
      case '/empty':
        res.writeHead(204)
        return res.end()
      case '/redirect':
        res.writeHead(302, { location: 'http://127.0.0.1/' })
        return res.end()
      default:
        res.writeHead(200, { 'content-type': 'text/html', 'x-ua': req.headers['user-agent'] ?? '' })
        return res.end(page)
    }
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  port = (server.address() as AddressInfo).port
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))

const init = () => ({ method: 'GET' as const, headers: { 'user-agent': 'test' }, redirect: 'manual' as const, signal: new AbortController().signal })
const loose = () => createPinnedFetch({ lookup: mockLookup({ 'site.test': '127.0.0.1' }), allowAddress: () => true })

describe('createPinnedFetch', () => {
  it('connects to the vetted address and returns a Response', async () => {
    const res = await loose()(`http://site.test:${port}/plain`, init())
    expect(res.status).toBe(200)
    expect(res.headers.get('x-ua')).toBe('test')
    expect(await res.text()).toContain('<title>Local</title>')
  })

  it.each(['/gzip', '/deflate', '/br'])('decompresses %s', async (path) => {
    const res = await loose()(`http://site.test:${port}${path}`, init())
    expect(await res.text()).toContain('<title>Local</title>')
    expect(res.headers.get('content-encoding')).toBeNull()
  })

  it('keeps repeated headers', async () => {
    const res = await loose()(`http://site.test:${port}/gzip`, init())
    expect(res.headers.get('set-cookie')).toContain('a=1')
    await res.body?.cancel()
  })

  it('a 204 has no body', async () => {
    const res = await loose()(`http://site.test:${port}/empty`, init())
    expect(res.status).toBe(204)
    expect(res.body).toBeNull()
  })

  it('never follows redirects itself', async () => {
    const res = await loose()(`http://site.test:${port}/redirect`, init())
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('http://127.0.0.1/')
  })

  it('refuses to connect when the name resolves to a private address (DNS rebinding)', async () => {
    // The guard saw a public address; by connect time DNS says loopback. The socket refuses.
    const pinned = createPinnedFetch({ lookup: mockLookup({ 'rebind.test': '127.0.0.1' }) })
    await expect(pinned(`http://rebind.test:${port}/`, init())).rejects.toThrow(/refused to connect/)
    const res = await guardedFetch(`http://rebind.test/`, { fetch: pinned, lookup: mockLookup() }).catch((e: Error) => e)
    expect(res).toBeInstanceOf(Error)
  })

  it('passes DNS errors through', async () => {
    const pinned = createPinnedFetch({ lookup: async () => Promise.reject(new Error('ENOTFOUND')) })
    await expect(pinned('http://gone.test/', init())).rejects.toThrow()
  })

  it('works through the guard end to end', async () => {
    const res = await guardedFetch(`http://site.test/plain`, {
      fetch: (url, i) => loose()(url.replace('site.test/', `site.test:${port}/`), i),
      lookup: mockLookup(),
    })
    expect(new TextDecoder().decode(res.body)).toContain('Local')
  })

  it('defaults: system lookup, public addresses only', async () => {
    await expect(createPinnedFetch()(`http://localhost:${port}/`, init())).rejects.toThrow(/refused/)
  })
})

describe('systemLookup', () => {
  it('resolves localhost to loopback, and fails on an invalid name', async () => {
    const addrs = await systemLookup('localhost')
    expect(addrs.length).toBeGreaterThan(0)
    await expect(systemLookup('no-such-host.invalid')).rejects.toThrow()
  })
})
