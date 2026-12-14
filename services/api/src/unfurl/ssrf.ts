// The SSRF guard for /unfurl. The api must never fetch an internal address:
// every outbound request goes through `guardedFetch`, which checks the scheme,
// port and hostname, resolves the hostname and checks every address, follows
// redirects by hand (re-checking each hop), caps the body at 2 MB and gives up
// after about 5 seconds.
import { BlockList, isIP } from 'node:net'

/** Thrown for anything the guard refuses, or a fetch that can't be completed. The route answers 400. */
export class UnfurlError extends Error {
  readonly reason: string
  constructor(reason: string, message: string) {
    super(message)
    this.name = 'UnfurlError'
    this.reason = reason
  }
}

export interface LookupAddress {
  address: string
  family: number
}
/** Resolves a hostname to every address it has (like `dns.promises.lookup(host, { all: true })`). */
export type Lookup = (hostname: string) => Promise<LookupAddress[]>

/** The subset of `fetch` the guard uses. Tests inject a mock; production uses `createPinnedFetch()`. */
export type FetchLike = (url: string, init: { method: 'GET'; headers: Record<string, string>; redirect: 'manual'; signal: AbortSignal }) => Promise<Response>

export const MAX_BYTES = 2 * 1024 * 1024
export const TIMEOUT_MS = 5000
export const MAX_REDIRECTS = 5

const blocked = new BlockList()
for (const [net, bits] of [
  ['0.0.0.0', 8], // "this" network, including 0.0.0.0
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // link-local, including the 169.254.169.254 metadata server
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, including 255.255.255.255
] as const) blocked.addSubnet(net, bits, 'ipv4')
for (const [net, bits] of [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['::', 96], // IPv4-compatible (deprecated)
  ['64:ff9b::', 96], // NAT64, embeds an IPv4 address
  ['64:ff9b:1::', 48],
  ['100::', 64], // discard
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4, embeds an IPv4 address
  ['fc00::', 7], // unique local (ULA)
  ['fe80::', 10], // link-local
  ['fec0::', 10], // site-local (deprecated)
  ['ff00::', 8], // multicast
] as const) blocked.addSubnet(net, bits, 'ipv6')

/** True when `ip` (a literal IPv4 or IPv6 address) is private, loopback, link-local or otherwise not on the public internet. */
export function isBlockedIp(ip: string): boolean {
  const bare = ip.replace(/^\[|\]$/g, '')
  const v = isIP(bare)
  if (v === 0) return true // not an address at all: refuse rather than guess
  if (v === 6) {
    // IPv4-mapped (::ffff:0:0/96) is refused outright, whatever IPv4 address it carries. (BlockList
    // can't hold that range: it treats every plain IPv4 address as mapped and would block them all.)
    const canon = new URL(`http://[${bare}]/`).hostname
    if (/^\[::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}\]$/.test(canon)) return true
  }
  return blocked.check(bare, v === 4 ? 'ipv4' : 'ipv6')
}

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain', '.home.arpa', '.lan', '.intranet', '.corp']

/**
 * Checks everything about a URL that doesn't need DNS: http(s) only, port 80, 443 or none, no credentials,
 * and a hostname that isn't localhost, an internal name or a private IP literal. The WHATWG URL parser has
 * already turned decimal, octal and hex IPv4 forms (2130706433, 0177.0.0.1, 0x7f.1) into dotted quads.
 */
export function checkUrl(raw: string | URL): URL {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    throw new UnfurlError('invalid_url', 'That is not a valid link.')
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new UnfurlError('scheme', 'Only http and https links can be added.')
  if (u.port !== '' && u.port !== '80' && u.port !== '443') throw new UnfurlError('port', 'Links on unusual ports cannot be added.')
  if (u.username || u.password) throw new UnfurlError('credentials', 'Links with a username or password cannot be added.')
  const host = u.hostname.toLowerCase().replace(/\.$/, '')
  if (!host) throw new UnfurlError('host', 'That link has no host.')
  const bare = host.replace(/^\[|\]$/g, '')
  if (isIP(bare)) {
    if (isBlockedIp(bare)) throw new UnfurlError('private_address', 'That link points to a private address.')
    return u
  }
  if (host === 'localhost' || !host.includes('.') || BLOCKED_SUFFIXES.some((s) => host.endsWith(s)) || host === 'metadata.google.internal') {
    throw new UnfurlError('private_host', 'That link points to a private host.')
  }
  // Anything that still looks numeric was an IP form the URL parser didn't normalise; refuse it.
  if (/^[0-9.]+$/.test(host) || /^0x[0-9a-f.x]+$/i.test(host)) throw new UnfurlError('private_address', 'That link points to a private address.')
  return u
}

/** Resolves the URL's hostname and refuses it if any address is blocked. Returns the vetted addresses. */
export async function checkResolved(u: URL, lookup: Lookup): Promise<LookupAddress[]> {
  const bare = u.hostname.replace(/^\[|\]$/g, '')
  if (isIP(bare)) return [{ address: bare, family: isIP(bare) }]
  let addrs: LookupAddress[]
  try {
    addrs = await lookup(bare)
  } catch {
    throw new UnfurlError('dns', `Couldn't find ${bare}.`)
  }
  if (addrs.length === 0) throw new UnfurlError('dns', `Couldn't find ${bare}.`)
  if (addrs.some((a) => isBlockedIp(a.address))) throw new UnfurlError('private_address', 'That link points to a private address.')
  return addrs
}

export interface GuardedResponse {
  /** The URL that finally answered, after redirects. */
  url: string
  status: number
  headers: Headers
  body: Uint8Array
}

export interface GuardOptions {
  fetch: FetchLike
  lookup: Lookup
  timeoutMs?: number
  maxBytes?: number
  accept?: string
}

const UA = 'Mozilla/5.0 (compatible; 8bitWCS-unfurl/1.0; +https://8bitwcs.com)'

/** GETs `url` under the guard. Throws UnfurlError for every refusal, timeout or network failure. */
export async function guardedFetch(url: string, opts: GuardOptions): Promise<GuardedResponse> {
  const maxBytes = opts.maxBytes ?? MAX_BYTES
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(new UnfurlError('timeout', 'That link took too long to answer.')), opts.timeoutMs ?? TIMEOUT_MS)
  const timedOut = () => ctrl.signal.reason instanceof UnfurlError
  try {
    let current = checkUrl(url)
    for (let hop = 0; ; hop++) {
      await race(checkResolved(current, opts.lookup), ctrl.signal)
      let res: Response
      try {
        res = await race(opts.fetch(current.href, {
          method: 'GET',
          headers: { 'user-agent': UA, accept: opts.accept ?? 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.5', 'accept-language': 'en' },
          redirect: 'manual',
          signal: ctrl.signal,
        }), ctrl.signal)
      } catch (e) {
        if (timedOut()) throw ctrl.signal.reason
        if (e instanceof UnfurlError) throw e
        throw new UnfurlError('network', "Couldn't reach that link.")
      }
      if (res.status >= 300 && res.status < 400 && res.headers.has('location')) {
        await res.body?.cancel().catch(() => {})
        if (hop >= MAX_REDIRECTS) throw new UnfurlError('redirects', 'That link redirects too many times.')
        let next: URL
        try {
          next = new URL(res.headers.get('location')!, current)
        } catch {
          throw new UnfurlError('invalid_url', 'That link redirects somewhere invalid.')
        }
        current = checkUrl(next)
        continue
      }
      const body = await readCapped(res, maxBytes, ctrl)
      return { url: current.href, status: res.status, headers: res.headers, body }
    }
  } finally {
    clearTimeout(timer)
  }
}

/** Settles with `p`, or rejects with the signal's reason as soon as it aborts. */
function race<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
    p.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
  })
}

async function readCapped(res: Response, maxBytes: number, ctrl: AbortController): Promise<Uint8Array> {
  const declared = Number(res.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel().catch(() => {})
    throw tooLarge()
  }
  if (!res.body) return new Uint8Array(0)
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await race(reader.read(), ctrl.signal)
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        ctrl.abort(tooLarge())
        await reader.cancel().catch(() => {})
        throw tooLarge()
      }
      chunks.push(value)
    }
  } catch (e) {
    if (e instanceof UnfurlError) throw e
    if (ctrl.signal.reason instanceof UnfurlError) throw ctrl.signal.reason
    throw new UnfurlError('network', "Couldn't read that link.")
  }
  const out = new Uint8Array(total)
  let off = 0
  for (const c of chunks) {
    out.set(c, off)
    off += c.byteLength
  }
  return out
}

const tooLarge = () => new UnfurlError('too_large', 'That page is too big to read (over 2 MB).')
