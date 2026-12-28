// What a scanned (or typed) code means. A dance card holds a /u/:handle link
// (profileUrl), an event poster an /e/code/:code link (eventCodeUrl). Typed
// codes can be a bare handle, "@handle" or an event code like BOPNIGHT.
import { Handle } from '@8bit/shared'

export type ScanTarget =
  | { kind: 'user'; handle: string }
  | { kind: 'event'; code: string }
  /** Typed text that could be either: a handle or an event code. */
  | { kind: 'either'; handle: string; code: string }

const EVENT_CODE = /^[A-Z0-9]{4,10}$/

function fromPath(path: string): ScanTarget | null {
  const u = /^\/u\/([^/?#]+)\/?$/.exec(path)
  if (u) {
    const handle = decodeURIComponent(u[1]).toLowerCase()
    return Handle.safeParse(handle).success ? { kind: 'user', handle } : null
  }
  const e = /^\/e\/code\/([^/?#]+)\/?$/.exec(path)
  if (e) {
    const code = decodeURIComponent(e[1]).toUpperCase()
    return EVENT_CODE.test(code) ? { kind: 'event', code } : null
  }
  return null
}

export function parseScan(raw: string): ScanTarget | null {
  const text = raw.trim()
  if (!text) return null
  // A link: any host (trainwcs.com, a preview channel, a QR from localhost in dev).
  if (/^https?:\/\//i.test(text)) {
    try {
      return fromPath(new URL(text).pathname)
    } catch {
      return null
    }
  }
  if (text.startsWith('/')) return fromPath(text.split(/[?#]/)[0])
  // "trainwcs.com/u/maya" without a scheme.
  const bare = /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)$/i.exec(text)
  if (bare) return fromPath(bare[1].split(/[?#]/)[0])

  if (text.startsWith('@')) {
    const handle = text.slice(1).toLowerCase()
    return Handle.safeParse(handle).success ? { kind: 'user', handle } : null
  }
  const handle = text.toLowerCase()
  const code = text.toUpperCase()
  const isHandle = Handle.safeParse(handle).success
  const isCode = EVENT_CODE.test(code)
  if (isHandle && isCode) return { kind: 'either', handle, code }
  if (isHandle) return { kind: 'user', handle }
  if (isCode) return { kind: 'event', code }
  return null
}
