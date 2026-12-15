// Gate 1, Integrations: the SSRF guard. Every case answers 400 bad_request in
// the shared error format, and nothing internal is ever fetched.
import { describe, expect, it } from 'vitest'
import { ApiError } from '@8bit/shared'
import { checkUrl, guardedFetch, isBlockedIp, UnfurlError } from '../../src/unfurl/index.ts'
import { html, mockFetch, mockLookup, redirect, setup } from './helpers.ts'

async function rejected(res: Response, reason?: string) {
  expect(res.status).toBe(400)
  const body = (await res.json()) as ApiError
  expect(ApiError.safeParse(body).success).toBe(true)
  expect(body.error.code).toBe('bad_request')
  if (reason) expect((body.error.details as { reason: string } | undefined)?.reason).toBe(reason)
}

describe('SSRF guard: URLs refused before any request', () => {
  it.each([
    ['file:///etc/passwd'],
    ['ftp://example.com/x'],
    ['gopher://example.com/'],
    ['javascript:alert(1)'],
    ['data:text/html,hi'],
  ])('non-http(s) scheme %s', async (url) => {
    const t = setup()
    await rejected(await t.post({ url }))
    expect(t.calls).toEqual([])
  })

  it.each([
    ['http://localhost/'],
    ['http://LOCALHOST./admin'],
    ['http://api.localhost/'],
    ['http://0.0.0.0/'],
    ['http://127.0.0.1/'],
    ['http://127.1.2.3:80/'],
    ['http://10.0.0.5/'],
    ['http://172.16.0.1/'],
    ['http://172.31.255.255/'],
    ['http://192.168.1.1/'],
    ['http://169.254.169.254/latest/meta-data/'],
    ['http://169.254.1.1/'],
    ['http://100.64.0.1/'],
    ['http://100.127.255.254/'],
    ['http://[::1]/'],
    ['http://[::]/'],
    ['http://[fe80::1]/'],
    ['http://[fc00::1]/'],
    ['http://[fd12:3456:789a::1]/'],
    ['http://[::ffff:127.0.0.1]/'],
    ['http://[::ffff:169.254.169.254]/'],
    ['http://[::ffff:8.8.8.8]/'],
    ['http://2130706433/'], // decimal 127.0.0.1
    ['http://0177.0.0.1/'], // octal
    ['http://0x7f.0x0.0x0.0x1/'], // hex
    ['http://0x7f000001/'], // hex, one number
    ['http://017700000001/'], // octal, one number
    ['http://3232235777/'], // decimal 192.168.1.1
    ['http://0xa9fea9fe/'], // hex 169.254.169.254
    ['http://127.1/'], // short form
    ['http://metadata.google.internal/computeMetadata/v1/'],
    ['http://metadata/'], // single-label name
    ['http://printer.local/'],
  ])('internal address %s', async (url) => {
    const t = setup()
    await rejected(await t.post({ url }))
    expect(t.calls).toEqual([])
  })

  it.each([['http://example.com:8080/'], ['https://example.com:22/'], ['http://example.com:6379/']])('port other than 80/443: %s', async (url) => {
    const t = setup()
    await rejected(await t.post({ url }), 'port')
    expect(t.calls).toEqual([])
  })

  it('ports 80 and 443 are fine', async () => {
    const t = setup({ 'http://example.com/': html('<title>A</title>'), 'https://example.com/': html('<title>B</title>') })
    expect((await t.post({ url: 'http://example.com:80/' })).status).toBe(200)
    expect((await t.post({ url: 'https://example.com:443/' })).status).toBe(200)
  })

  it('credentials in the URL are refused', async () => {
    await rejected(await setup().post({ url: 'https://user:pw@example.com/' }), 'credentials')
  })
})

describe('SSRF guard: DNS', () => {
  it.each([
    ['127.0.0.1'],
    ['10.1.2.3'],
    ['169.254.169.254'],
    ['192.168.0.10'],
    ['100.64.1.1'],
    ['::1'],
    ['fd00::5'],
    ['fe80::abcd'],
    ['::ffff:10.0.0.1'],
  ])('a hostname that resolves to %s is refused', async (ip) => {
    const t = setup({}, { lookup: mockLookup({ 'evil.example.com': ip }) })
    await rejected(await t.post({ url: 'https://evil.example.com/' }), 'private_address')
    expect(t.calls).toEqual([])
  })

  it('one private address among public ones is enough to refuse', async () => {
    const t = setup({}, { lookup: mockLookup({ 'mixed.example.com': ['93.184.216.34', '10.0.0.1'] }) })
    await rejected(await t.post({ url: 'https://mixed.example.com/' }), 'private_address')
  })

  it('a hostname that does not resolve is refused', async () => {
    const lookup = async () => {
      throw Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' })
    }
    await rejected(await setup({}, { lookup }).post({ url: 'https://nope.example.com/' }), 'dns')
    await rejected(await setup({}, { lookup: async () => [] }).post({ url: 'https://empty.example.com/' }), 'dns')
  })
})

describe('SSRF guard: redirects', () => {
  it.each([
    ['http://127.0.0.1/admin'],
    ['http://169.254.169.254/latest/meta-data/iam/'],
    ['http://[::1]/'],
    ['http://localhost:80/'],
    ['file:///etc/passwd'],
    ['http://10.0.0.1/'],
  ])('a redirect into %s is refused without following it', async (target) => {
    const t = setup({ 'https://short.example.com/go': redirect(target) })
    await rejected(await t.post({ url: 'https://short.example.com/go' }))
    expect(t.calls).toEqual(['https://short.example.com/go'])
  })

  it('a redirect to a hostname that resolves privately is refused', async () => {
    const t = setup({ 'https://short.example.com/go': redirect('https://internal.example.com/') }, { lookup: mockLookup({ 'internal.example.com': '10.9.8.7' }) })
    await rejected(await t.post({ url: 'https://short.example.com/go' }), 'private_address')
    expect(t.calls).toEqual(['https://short.example.com/go'])
  })

  it('a relative redirect is resolved and re-checked', async () => {
    const t = setup({ 'https://a.example.com/x': redirect('/y', 307), 'https://a.example.com/y': html('<title>Y</title>') })
    const res = await t.post({ url: 'https://a.example.com/x' })
    expect(res.status).toBe(200)
    expect(t.calls).toEqual(['https://a.example.com/x', 'https://a.example.com/y'])
  })

  it('at most 5 redirects are followed', async () => {
    const routes: Record<string, Response> = {}
    for (let i = 0; i < 6; i++) routes[`https://loop.example.com/${i}`] = redirect(`https://loop.example.com/${i + 1}`)
    routes['https://loop.example.com/6'] = html('<title>end</title>')
    const t = setup(routes)
    await rejected(await t.post({ url: 'https://loop.example.com/0' }), 'redirects')
    expect(t.calls).toHaveLength(6)
    // Five hops is fine.
    const t5 = setup({ ...routes, 'https://loop.example.com/1': redirect('https://loop.example.com/6') })
    expect((await t5.post({ url: 'https://loop.example.com/0' })).status).toBe(200)
  })

  it('a redirect with a broken Location is refused', async () => {
    const t = setup({ 'https://a.example.com/x': redirect('http://[bad') })
    await rejected(await t.post({ url: 'https://a.example.com/x' }), 'invalid_url')
  })
})

describe('SSRF guard: size and time', () => {
  const big = 2 * 1024 * 1024 + 1

  it('a response over 2 MB is refused (streamed, no Content-Length)', async () => {
    let pulled = 0
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        pulled += 64 * 1024
        c.enqueue(new Uint8Array(64 * 1024).fill(0x61))
        if (pulled > 10 * 1024 * 1024) c.close()
      },
    })
    const t = setup({ 'https://huge.example.com/': () => new Response(stream, { headers: { 'content-type': 'text/html' } }) })
    await rejected(await t.post({ url: 'https://huge.example.com/' }), 'too_large')
    expect(pulled).toBeLessThan(3 * 1024 * 1024) // stopped reading right after the cap
  })

  it('a declared Content-Length over 2 MB is refused before reading', async () => {
    const t = setup({ 'https://huge.example.com/': () => new Response('x', { headers: { 'content-type': 'text/html', 'content-length': String(big) } }) })
    await rejected(await t.post({ url: 'https://huge.example.com/' }), 'too_large')
  })

  it('exactly 2 MB is fine', async () => {
    const body = new Uint8Array(2 * 1024 * 1024).fill(0x20)
    const t = setup({ 'https://edge.example.com/': html(body) })
    expect((await t.post({ url: 'https://edge.example.com/' })).status).toBe(200)
  })

  it('a server that never answers times out', async () => {
    const hang = (init: { signal: AbortSignal }) =>
      new Promise<Response>((_, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    const t = setup({ 'https://slow.example.com/': hang }, { timeoutMs: 30 })
    await rejected(await t.post({ url: 'https://slow.example.com/' }), 'timeout')
  })

  it('a fetch that ignores the abort signal still times out', async () => {
    const t = setup({ 'https://slow.example.com/': () => new Promise<Response>(() => {}) }, { timeoutMs: 30 })
    await rejected(await t.post({ url: 'https://slow.example.com/' }), 'timeout')
  })

  it('a body that stalls mid-stream times out', async () => {
    const stalled = new ReadableStream<Uint8Array>({ start: (c) => c.enqueue(new TextEncoder().encode('<title>')) })
    const t = setup({ 'https://slow.example.com/': () => new Response(stalled, { headers: { 'content-type': 'text/html' } }) }, { timeoutMs: 30 })
    await rejected(await t.post({ url: 'https://slow.example.com/' }), 'timeout')
  })

  it('a stream that errors is a network failure', async () => {
    const broken = new ReadableStream<Uint8Array>({ pull: (c) => c.error(new Error('reset')) })
    const t = setup({ 'https://broken.example.com/': () => new Response(broken, { headers: { 'content-type': 'text/html' } }) })
    await rejected(await t.post({ url: 'https://broken.example.com/' }), 'network')
  })

  it('a connection failure is a 400 network error', async () => {
    const t = setup({ 'https://down.example.com/': () => Promise.reject(new TypeError('fetch failed')) })
    await rejected(await t.post({ url: 'https://down.example.com/' }), 'network')
  })
})

describe('SSRF guard: unit helpers', () => {
  it('isBlockedIp', () => {
    for (const ip of ['127.0.0.1', '10.0.0.1', '172.20.0.1', '192.168.5.5', '169.254.169.254', '100.64.0.0', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fe80::1', 'fc00::', 'fdff::1', '::ffff:1.2.3.4', '[::1]', 'not-an-ip', '64:ff9b::a00:1', '2002:a00:1::'])
      expect(isBlockedIp(ip), ip).toBe(true)
    for (const ip of ['93.184.216.34', '8.8.8.8', '172.32.0.1', '100.128.0.1', '2606:4700:4700::1111', '2001:4860:4860::8888'])
      expect(isBlockedIp(ip), ip).toBe(false)
  })

  it('checkUrl rejects garbage', () => {
    expect(() => checkUrl('not a url')).toThrow(UnfurlError)
    expect(() => checkUrl('https://example.com/')).not.toThrow()
    expect(() => checkUrl('https://8.8.8.8/')).not.toThrow()
  })

  it('a public IP literal skips DNS', async () => {
    const lookup = mockLookup()
    const f = mockFetch({ 'https://8.8.8.8/': html('<title>dns</title>') })
    const res = await guardedFetch('https://8.8.8.8/', { fetch: f.fetch, lookup })
    expect(res.status).toBe(200)
    expect(lookup.calls).toEqual([])
  })

  it('a 204 with no body reads as empty', async () => {
    const f = mockFetch({ 'https://a.example.com/': new Response(null, { status: 204 }) })
    const res = await guardedFetch('https://a.example.com/', { fetch: f.fetch, lookup: mockLookup() })
    expect(res.body.byteLength).toBe(0)
  })
})
