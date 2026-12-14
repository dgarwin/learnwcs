// Analytics: every player action is sent as one event that carries the whole state of the site.
//
// - Parts of the app register a small state provider with `provideState(key, fn)`; a snapshot calls them all.
// - `track(name, props)` builds an event around a fresh snapshot and hands it to every sink.
// - Sinks decide where events go: the local log (always), and a remote endpoint when one is configured.
// - A replay (scripts/replay.mjs) feeds a recorded log back through the app and checks each snapshot.
//
// No free text the player types is ever recorded, only its length.

export const SCHEMA = 1

export interface AnalyticsEvent {
  v: number
  /** One per page load. */
  session: string
  /** Order within the session, from 0. */
  seq: number
  /** Milliseconds since the session started. */
  t: number
  /** Wall-clock time, ISO 8601. */
  at: string
  /** What happened, e.g. "game.press" or "click". */
  name: string
  /** Is this something the player did? Replays re-enact actions and only check the rest. */
  action: boolean
  props?: Record<string, unknown>
  /** The whole state of the site, taken just before the action is applied. */
  state: Record<string, unknown>
}

export interface Sink {
  send(e: AnalyticsEvent): void
  /** Called when the page is being hidden or closed: send anything still queued. */
  flush?(): void
}

type Provider = () => unknown

const providers = new Map<string, Provider>()
const sinks: Sink[] = []

// ---- session and replay mode

const REPLAY_KEY = 'eightbitwcs:replay'
interface ReplayConfig {
  seed: number
  session?: string
}
function readReplay(): ReplayConfig | null {
  try {
    const raw = sessionStorage.getItem(REPLAY_KEY)
    return raw ? (JSON.parse(raw) as ReplayConfig) : null
  } catch {
    return null
  }
}
/** Set by the replay tool before the page loads. Replays send nothing anywhere but the local page. */
export const replay = readReplay()

const randomId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
export const session = replay?.session ? `replay-${replay.session}` : randomId()
/** Seeds the game's shuffles, so a replay sees the same word choices in the same order. */
export const seed = replay?.seed ?? Math.floor(Math.random() * 2 ** 31)
const t0 = performance.now()
let seq = 0

// mulberry32: small, fast, good enough for shuffling a word list.
let rs = seed >>> 0
export function random(): number {
  rs = (rs + 0x6d2b79f5) >>> 0
  let x = rs
  x = Math.imul(x ^ (x >>> 15), x | 1)
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296
}

// ---- state

/** Register a piece of state. Returns a function that removes it (for components that unmount). */
export function provideState(key: string, fn: Provider): () => void {
  providers.set(key, fn)
  return () => {
    if (providers.get(key) === fn) providers.delete(key)
  }
}

/** The whole state of the site, right now. A provider that throws reports its error instead. */
export function snapshot(): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, fn] of providers) {
    try {
      out[k] = fn()
    } catch (e) {
      out[k] = { error: String(e) }
    }
  }
  return out
}

// ---- events

export function addSink(s: Sink) {
  sinks.push(s)
}

function emit(name: string, action: boolean, props?: Record<string, unknown>) {
  const e: AnalyticsEvent = {
    v: SCHEMA,
    session,
    seq: seq++,
    t: Math.round(performance.now() - t0),
    at: new Date().toISOString(),
    name,
    action,
    props,
    state: snapshot(),
  }
  for (const s of sinks) {
    try {
      s.send(e)
    } catch {
      /* a broken sink never breaks the game */
    }
  }
  return e
}

/** Something the player did. Call it before applying the action, so the state is what they saw. */
export const track = (name: string, props?: Record<string, unknown>) => emit(name, true, props)
/** Something that happened on its own: a stage began, the audio was interrupted, the page was hidden. */
export const note = (name: string, props?: Record<string, unknown>) => emit(name, false, props)

export function flush() {
  for (const s of sinks) s.flush?.()
}

// ---- sinks

const LOG_KEY = 'eightbitwcs:analytics:v1'
const LOG_MAX = 2000

/** Keeps the most recent events in this browser, so a session can be exported and replayed. */
export function localSink(): Sink & { read(): AnalyticsEvent[]; clear(): void } {
  let log: AnalyticsEvent[] = []
  try {
    log = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as AnalyticsEvent[]
  } catch {
    log = []
  }
  let dirty = false
  const save = () => {
    if (!dirty) return
    dirty = false
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(log))
    } catch {
      // Storage full: keep the newer half.
      log = log.slice(-Math.floor(LOG_MAX / 2))
    }
  }
  let timer = 0
  return {
    send(e) {
      log.push(e)
      if (log.length > LOG_MAX) log = log.slice(-LOG_MAX)
      dirty = true
      clearTimeout(timer)
      timer = window.setTimeout(save, 500)
    },
    flush: save,
    read: () => log,
    clear() {
      log = []
      dirty = true
      save()
    },
  }
}

/** Posts events in batches to a collector URL as JSON arrays. */
export function httpSink(url: string, batch = 20): Sink {
  let queue: AnalyticsEvent[] = []
  const post = (useBeacon: boolean) => {
    if (!queue.length) return
    const body = JSON.stringify(queue)
    queue = []
    if (useBeacon && navigator.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }))) return
    void fetch(url, { method: 'POST', body, keepalive: true, headers: { 'content-type': 'text/plain' } }).catch(() => {})
  }
  let timer = 0
  return {
    send(e) {
      queue.push(e)
      if (queue.length >= batch) post(false)
      else {
        clearTimeout(timer)
        timer = window.setTimeout(() => post(false), 5000)
      }
    },
    flush: () => post(true),
  }
}

// ---- describing what was clicked, so a replay can click the same thing

/** A short, stable name for a control: its data-track, else its aria-label, else its text. */
export function describe(el: Element): string {
  const named = el.closest('[data-track], button, a, [role="option"], [role="button"], summary, label')
  if (!named) return ''
  const tag = named.tagName.toLowerCase()
  const name = named.getAttribute('data-track') ?? named.getAttribute('aria-label') ?? (named.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  return `${tag}:${name}`
}

/** The visible control with this description, if there is one. */
export function find(desc: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>('[data-track], button, a, [role="option"], [role="button"], summary, label')) {
    if (describe(el) === desc && el.getClientRects().length) return el
  }
  return null
}
