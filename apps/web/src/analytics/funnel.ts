// WS-ANALYTICS: the journey funnel on the phone.
//
// The onboarding screens already note each step as `journey.<step>`
// (features/onboarding/journey.ts). This listens to those notes as an
// analytics sink and turns the ones the funnel counts into collector events,
// so no screen has to call anything twice:
//
//   journey.link_opened                  -> link_opened (friend link)
//   journey.character_made               -> character_made
//   journey.account                      -> account
//   journey.first_visit                  -> first_visit
//   journey.share                        -> first_share
//   journey.scan_received, or a friend
//   made from a scanned QR code          -> first_scan {side: received}
//
// It adds what no screen can see:
// - the entry route (friend link, event poster, direct), from the first path
//   this phone opened, stamped on every event; for posters and direct opens,
//   that first open is the link_opened step;
// - first_scan {side: given}: someone scanned my code (a friendship made by
//   QR that this phone didn't scan), checked on app open;
// - day2_return and day7_return, on app open, from users/{uid}.createdAt.
//
// Privacy: only names, kinds and counts. No email, no coordinates, no free
// text (the feedback note is the one exception, cleaned by cleanNote). The
// user is their uid, which the collector reads from the ID token.
import { firebaseWorthLoading } from '../data/storedSession.ts'
import { note, type AnalyticsEvent, type Sink } from './analytics.ts'
import { createCollector, fetchPost, type Collector } from './collect.ts'
import { accountDay, cleanNote, entryFor, type Entry, type EventName, type EventProps, type FeedbackChoice } from './events.ts'

const ENTRY_KEY = '8bit.analytics.entry.v1'

type Props = Record<string, unknown> | undefined
const str = (v: unknown) => (typeof v === 'string' ? v : undefined)
function only(p: Record<string, unknown>): EventProps | undefined {
  const out: EventProps = {}
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null) out[k] = v as string | number | boolean
  return Object.keys(out).length ? out : undefined
}
const token = (v: unknown) => {
  const s = str(v)?.toLowerCase()
  return s && /^[a-z][a-z0-9_-]{0,23}$/.test(s) ? s : undefined
}

/** The collector event for a `journey.*` note, if the funnel counts it. Props are picked, never passed through. */
export function fromJourney(name: string, p: Props = {}): { name: EventName; props?: EventProps } | null {
  switch (name) {
    case 'journey.link_opened':
      return { name: 'link_opened', props: only({ via: p.via === 'qr' ? 'qr' : p.via === 'link' ? 'link' : undefined }) }
    case 'journey.character_made':
      return { name: 'character_made', props: only({ role: ['lead', 'follow', 'both'].includes(str(p.role) ?? '') ? p.role : undefined }) }
    case 'journey.account':
      return { name: 'account', props: only({ method: p.method === 'google' || p.method === 'email' ? p.method : undefined }) }
    case 'journey.first_visit':
      return { name: 'first_visit', props: only({ friend: typeof p.friend === 'boolean' ? p.friend : undefined }) }
    case 'journey.share':
      return { name: 'first_share', props: only({ what: token(p.what), how: token(p.how) }) }
    case 'journey.scan_received':
      return { name: 'first_scan', props: only({ side: 'received', kind: p.kind === 'event' ? 'event' : p.kind === 'user' ? 'user' : undefined }) }
    case 'journey.friend_made':
      return p.via === 'qr' ? { name: 'first_scan', props: { side: 'received', kind: 'user' } } : null
    default:
      return null
  }
}

/** Records day2_return and day7_return as due, given when the account was made. */
export function recordReturns(c: Pick<Collector, 'record' | 'has'>, createdAt: string, now: Date) {
  const day = accountDay(createdAt, now)
  if (!Number.isFinite(day)) return
  if (day >= 2 && !c.has('day2_return')) c.record('day2_return', { day })
  if (day >= 7 && !c.has('day7_return')) c.record('day7_return', { day })
}

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** The entry route for this phone: the first path it ever opened. Returns it, and whether this is that first open. */
export function stampEntry(s: Pick<Storage, 'getItem' | 'setItem'> | null, pathname: string): { entry: Entry; first: boolean } {
  const saved = s?.getItem(ENTRY_KEY)
  if (saved === 'friend' || saved === 'poster' || saved === 'direct') return { entry: saved, first: false }
  const entry = entryFor(pathname)
  try {
    s?.setItem(ENTRY_KEY, entry)
  } catch {
    /* counted as a first open again next time; the collector drops the repeat */
  }
  return { entry, first: true }
}

let collector: Collector | null = null

/** The collector URL: VITE_ANALYTICS_URL, else the api behind Hosting's /api rewrite. */
export const COLLECTOR_URL = (import.meta.env.VITE_ANALYTICS_URL as string | undefined) || '/api/analytics'

/** Sends the one-question feedback answer (its own event, once per user). */
export function recordFeedback(choice: FeedbackChoice, noteText: string | undefined, sessions?: number): boolean {
  const n = noteText ? cleanNote(noteText) : ''
  return collector?.record('feedback', { choice, ...(sessions === undefined ? {} : { sessions }), ...(n ? { note: n } : {}) }) ?? false
}

export interface FunnelOptions {
  /** Firestore builds send to the collector; fake builds only keep the outbox. */
  firestore: boolean
  pathname: string
  replay: boolean
}

/** Starts the funnel. Returns the sink to add to the analytics. */
export function startFunnel(opts: FunnelOptions): Sink {
  const s = storage()
  const { entry, first } = stampEntry(s, opts.pathname)
  collector = createCollector({
    storage: s,
    now: () => new Date(),
    entry: () => entry,
    post: fetchPost(COLLECTOR_URL),
    // A copy in the local log, so the journey can be checked on the phone too.
    onRecord: (e) => note(`collect.${e.name}`, { entry: e.entry, ...(e.name === 'feedback' ? { choice: e.props?.choice ?? '' } : e.props) }),
  })
  const c = collector
  if (first && entry !== 'friend') {
    const via = new URLSearchParams(location.search).get('via')
    c.record('link_opened', via === 'qr' ? { via: 'qr' } : undefined)
  }
  if (opts.firestore && !opts.replay) void connectFirebase(c)

  const flushNow = () => void c.flush()
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushNow()
  })
  window.addEventListener('pagehide', flushNow)

  return {
    send(e: AnalyticsEvent) {
      if (!e.name.startsWith('journey.')) return
      const f = fromJourney(e.name, e.props)
      if (f) c.record(f.name, f.props)
    },
  }
}

/** Debug and test handle: what is waiting to be sent. */
export function funnelOutbox() {
  return collector?.outbox() ?? []
}

/** Firestore builds: follow sign-in, and check returns and scans on each open. */
async function connectFirebase(c: Collector) {
  try {
    await firebaseWorthLoading()
    const [{ getFirebase }, { onAuthStateChanged }, fs] = await Promise.all([
      import('../data/firebase.ts'),
      import('firebase/auth'),
      import('firebase/firestore'),
    ])
    const { auth, db } = getFirebase()
    let createdAt: string | null = null
    let uid: string | null = null

    const checkOpen = async () => {
      const who = uid
      if (!who) return
      try {
        if (!c.has('day7_return')) {
          createdAt ??= (((await fs.getDoc(fs.doc(db, 'users', who))).get('createdAt') as string | undefined) ?? null)
          if (createdAt && uid === who) recordReturns(c, createdAt, new Date())
        }
        if (!c.has('first_scan') && createdAt) {
          const col = fs.collection(db, 'friendships')
          const byQr = (side: 'a' | 'b') => fs.getDocs(fs.query(col, fs.where(side, '==', who), fs.where('via', '==', 'qr'), fs.limit(1)))
          const [a, b] = await Promise.all([byQr('a'), byQr('b')])
          if ((!a.empty || !b.empty) && uid === who) c.record('first_scan', { side: 'given', kind: 'user' })
        }
      } catch {
        /* offline or not allowed yet: next open */
      }
    }

    onAuthStateChanged(auth, (u) => {
      uid = u?.uid ?? null
      createdAt = null
      c.setUser(uid, u ? () => u.getIdToken() : undefined)
      void checkOpen()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void checkOpen()
    })
  } catch {
    /* Firebase failed to load: events stay in the outbox */
  }
}
