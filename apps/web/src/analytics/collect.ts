// WS-ANALYTICS: the phone's side of the collector. Funnel events and the
// feedback answer go into an outbox kept in localStorage, and are POSTed in
// batches (at most 50) to the collector with the signed-in user's ID token.
//
// - Each event name is recorded at most once per user on this phone (the
//   collector also drops repeats, so a cleared phone can't double count).
// - Before anyone is signed in (the first steps of onboarding), events wait
//   in the outbox and belong to whoever signs in first, usually the
//   anonymous user onboarding makes, which keeps its uid when it is linked.
// - Nothing is sent without a user: the fake build never sends.
// - 400 means the collector will never take it: those are dropped. Other
//   failures are retried later.
import { BATCH_MAX, type CollectedEvent, type Entry, type EventName, type EventProps } from './events.ts'

export type PostResult = 'ok' | 'rejected' | 'retry'

export interface CollectorDeps {
  storage: Pick<Storage, 'getItem' | 'setItem'> | null
  now: () => Date
  entry: () => Entry
  /** Sends one batch with the user's token. */
  post: (events: Omit<CollectedEvent, 'uid'>[], token: string) => Promise<PostResult>
  /** Called for every event recorded, e.g. to copy it into the local log. */
  onRecord?: (e: CollectedEvent) => void
  /** Wait before the first retry; it doubles on each failure in a row, up to a minute. Default 2 s. */
  retryMs?: number
  setTimer?: (fn: () => void, ms: number) => unknown
}

export interface Collector {
  /** Records an event unless this user (or this phone, before sign-in) already has it. Returns whether it was recorded. */
  record(name: EventName, props?: EventProps): boolean
  /** Whether this user (or this phone, before sign-in) already recorded it. */
  has(name: EventName): boolean
  /** Who is signed in now, and how to get their token. null when signed out. */
  setUser(uid: string | null, token?: () => Promise<string>): void
  /** Sends what is waiting for the current user. Resolves when done. */
  flush(): Promise<void>
  outbox(): CollectedEvent[]
}

const OUTBOX = '8bit.analytics.outbox.v1'
const SENT = '8bit.analytics.sent.v1'
/** Kept for the signed-out phone. */
const NOBODY = ''
const OUTBOX_MAX = 200

function read<T>(s: CollectorDeps['storage'], key: string, fallback: T): T {
  try {
    const raw = s?.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function write(s: CollectorDeps['storage'], key: string, value: unknown) {
  try {
    s?.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or off: this page still has it in memory */
  }
}

export function createCollector(deps: CollectorDeps): Collector {
  let outbox = read<CollectedEvent[]>(deps.storage, OUTBOX, [])
  let sent = read<Record<string, EventName[]>>(deps.storage, SENT, {})
  let uid: string | null = null
  let token: (() => Promise<string>) | undefined
  let flushing: Promise<void> | null = null
  let retryArmed = false
  let failures = 0
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms))

  const save = () => {
    if (outbox.length > OUTBOX_MAX) outbox = outbox.slice(-OUTBOX_MAX)
    write(deps.storage, OUTBOX, outbox)
    write(deps.storage, SENT, sent)
  }
  const owner = () => uid ?? NOBODY
  const hasFor = (who: string, name: EventName) => (sent[who] ?? []).includes(name)
  const mark = (who: string, name: EventName) => {
    sent = { ...sent, [who]: [...(sent[who] ?? []), name] }
  }

  /** Signed-out events become the new user's, unless that user already has the same one. */
  const adopt = (who: string) => {
    const kept: CollectedEvent[] = []
    for (const e of outbox) {
      if (e.uid !== undefined) {
        kept.push(e)
        continue
      }
      if (hasFor(who, e.name)) continue
      mark(who, e.name)
      kept.push({ ...e, uid: who })
    }
    outbox = kept
    sent = Object.fromEntries(Object.entries(sent).filter(([k]) => k !== NOBODY))
    save()
  }

  const retryLater = () => {
    if (retryArmed) return
    retryArmed = true
    setTimer(() => {
      retryArmed = false
      void c.flush()
    }, Math.min(60_000, (deps.retryMs ?? 2_000) * 2 ** failures++))
  }

  const flushOnce = async () => {
    // Backing off after a failure: the timer sends next.
    while (uid && token && !retryArmed) {
      const who = uid
      const batch = outbox.filter((e) => e.uid === who).slice(0, BATCH_MAX)
      if (!batch.length) return
      let result: PostResult
      try {
        result = await deps.post(batch.map((e) => ({ name: e.name, at: e.at, entry: e.entry, ...(e.props ? { props: e.props } : {}) })), await token())
      } catch {
        result = 'retry'
      }
      if (result === 'retry') {
        retryLater()
        return
      }
      failures = 0
      // Sent, or refused for good: either way it leaves the outbox.
      outbox = outbox.filter((e) => !batch.includes(e))
      save()
    }
  }

  const c: Collector = {
    record(name, props) {
      const who = owner()
      if (hasFor(who, name)) return false
      mark(who, name)
      const e: CollectedEvent = { name, at: deps.now().toISOString(), entry: deps.entry(), ...(props ? { props } : {}), ...(uid ? { uid } : {}) }
      outbox.push(e)
      save()
      deps.onRecord?.(e)
      void c.flush()
      return true
    },
    has: (name) => hasFor(owner(), name),
    setUser(next, getToken) {
      uid = next
      token = next ? getToken : undefined
      if (next) {
        adopt(next)
        void c.flush()
      }
    },
    flush() {
      // One at a time; a flush asked for during another runs right after it.
      const run = (flushing ?? Promise.resolve()).then(flushOnce)
      const tail = run.catch(() => {})
      flushing = tail
      void tail.then(() => {
        if (flushing === tail) flushing = null
      })
      return run
    },
    outbox: () => outbox.map((e) => ({ ...e })),
  }
  return c
}

/** POSTs a batch as {events} JSON. 400/413/422 are final; everything else is worth a retry. */
export function fetchPost(url: string, fetchFn: typeof fetch = (...a) => fetch(...a)): CollectorDeps['post'] {
  return async (events, token) => {
    const res = await fetchFn(url, {
      method: 'POST',
      keepalive: true,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ events }),
    })
    if (res.ok) return 'ok'
    return res.status === 400 || res.status === 413 || res.status === 422 ? 'rejected' : 'retry'
  }
}
