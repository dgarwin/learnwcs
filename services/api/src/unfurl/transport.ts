// The production fetch for /unfurl: plain node:http(s), with the connection
// pinned to an address that passed the SSRF check. The hostname is resolved
// and checked inside the socket's own `lookup`, so a DNS answer that changes
// between the guard's check and the connect (DNS rebinding) can't reach a
// private address. Redirects are never followed here; the guard does that.
import { lookup as dnsLookup } from 'node:dns'
import { request as httpRequest, type IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { LookupFunction } from 'node:net'
import { Readable } from 'node:stream'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import { isBlockedIp, type FetchLike, type Lookup, type LookupAddress } from './ssrf.ts'

/** `dns.lookup` with every address, as a promise. The default `lookup` for the guard. */
export const systemLookup: Lookup = (hostname) =>
  new Promise((resolve, reject) => {
    dnsLookup(hostname, { all: true, verbatim: true }, (err, addrs) => (err ? reject(err) : resolve(addrs as LookupAddress[])))
  })

export interface PinnedFetchOptions {
  /** Resolves hostnames. Defaults to the system resolver. */
  lookup?: Lookup
  /** Which addresses may be connected to. Defaults to public addresses only. Tests loosen it to reach a local server. */
  allowAddress?: (ip: string) => boolean
}

/** A `fetch` for the guard whose sockets only ever connect to vetted public addresses. */
export function createPinnedFetch(opts: PinnedFetchOptions = {}): FetchLike {
  const resolve = opts.lookup ?? systemLookup
  const allow = opts.allowAddress ?? ((ip: string) => !isBlockedIp(ip))
  const pinnedLookup: LookupFunction = (hostname, options, cb) => {
    const done = cb as (err: Error | null, address: string | LookupAddress[], family?: number) => void
    resolve(hostname).then(
      (addrs) => {
        const ok = addrs.length > 0 && addrs.every((a) => allow(a.address))
        if (!ok) return done(Object.assign(new Error(`refused to connect to ${hostname}`), { code: 'EBLOCKED' }), '', 0)
        if ((options as { all?: boolean }).all) return done(null, addrs)
        done(null, addrs[0].address, addrs[0].family)
      },
      (err: Error) => done(err, '', 0),
    )
  }

  return (url, init) =>
    new Promise<Response>((resolveRes, reject) => {
      const u = new URL(url)
      const request = u.protocol === 'https:' ? httpsRequest : httpRequest
      const req = request(
        u,
        {
          method: init.method,
          headers: { ...init.headers, 'accept-encoding': 'gzip, deflate, br' },
          lookup: pinnedLookup,
          signal: init.signal,
        },
        (res) => resolveRes(toResponse(res)),
      )
      req.on('error', reject)
      req.end()
    })
}

const NO_BODY = new Set([101, 204, 205, 304])

function toResponse(res: IncomingMessage): Response {
  const headers = new Headers()
  for (const [k, v] of Object.entries(res.headers)) {
    if (v === undefined) continue
    for (const one of Array.isArray(v) ? v : [v]) headers.append(k, one)
  }
  const status = res.statusCode ?? 502
  if (NO_BODY.has(status)) {
    res.resume()
    return new Response(null, { status, headers })
  }
  const enc = (res.headers['content-encoding'] ?? '').toLowerCase()
  let stream: Readable = res
  if (enc === 'gzip' || enc === 'x-gzip') stream = res.pipe(createGunzip())
  else if (enc === 'deflate') stream = res.pipe(createInflate())
  else if (enc === 'br') stream = res.pipe(createBrotliDecompress())
  if (stream !== res) {
    res.on('error', (e) => stream.destroy(e))
    headers.delete('content-encoding')
    headers.delete('content-length')
  }
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status, headers })
}
