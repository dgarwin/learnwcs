// How the app is used, sent to POST /api/analytics/activity and on into
// BigQuery (analytics.activity). A short allowlist of product events with
// counts, kinds and ids only (the api keeps the same list in
// services/api/src/routes/activityEvents.ts; a test checks they match): no
// free text, no email, no coordinates, no full paths.
//
// Kept cheap:
// - events wait in a small queue and go in batches of up to 50, every 30 s,
//   when the queue fills, or when the app is hidden (keepalive fetch);
// - at most DAILY_CAP events a day from one phone, and the same screen twice
//   in a row counts once;
// - only Firestore builds send, and only for a signed-in user. Nothing is
//   retried forever: a batch the api refuses is dropped, and the queue keeps
//   at most QUEUE_MAX.
import { firebaseWorthLoading } from '../data/storedSession.ts'
import type { PostResult } from './collect.ts'
import { fetchPost } from './collect.ts'

import { ACTIVITY_NAMES, SCREENS, type ActivityName, type ScreenName } from './activityNames.ts'

export { ACTIVITY_NAMES, SCREENS, type ActivityName, type ScreenName }

export type ActivityProps = Record<string, string | number | boolean>

export interface ActivityEvent {
  name: ActivityName
  at: string
  session: string
  props: ActivityProps
}

export const BATCH_MAX = 50
export const DAILY_CAP = 400
const QUEUE_MAX = 200
const FLUSH_MS = 30_000
const CAP_KEY = '8bit.activity.day.v1'

/** The screen for a path: a fixed name, never the path itself (ids stay on the phone). */
export function screenOf(pathname: string): ScreenName {
  const p = pathname.replace(/\/+$/, '') || '/'
  const exact: Record<string, ScreenName> = {
    '/': 'train', '/train': 'train', '/train/practice': 'practice', '/train/play': 'play',
    '/library': 'library', '/library/add': 'library_add', '/circuits/new': 'circuit_new',
    '/friends': 'friends', '/friends/search': 'friends_search', '/ranks': 'ranks', '/settings': 'settings',
    '/scan': 'scan', '/find': 'find',
  }
  if (exact[p]) return exact[p]
  if (p.startsWith('/circuits/')) return 'circuit'
  if (p.startsWith('/c/')) return 'drill'
  if (p.startsWith('/s/') || p.startsWith('/u/') || p === '/studio' || p.startsWith('/studio/')) return 'studio'
  if (p.startsWith('/e/')) return 'event'
  if (p.startsWith('/start')) return 'start'
  if (p.startsWith('/settings')) return 'settings'
  return 'other'
}

export interface ActivityDeps {
  /** Sends one batch with the user's token. */
  post: (events: ActivityEvent[], token: string) => Promise<PostResult>
  now: () => Date
  storage: Pick<Storage, 'getItem' | 'setItem'> | null
  setTimer?: (fn: () => void, ms: number) => unknown
  session?: string
}

export interface Activity {
  track(name: ActivityName, props: ActivityProps): void
  setUser(uid: string | null, token?: () => Promise<string>): void
  flush(): Promise<void>
  queue(): readonly ActivityEvent[]
}

const randomSession = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export function createActivity(deps: ActivityDeps): Activity {
  const session = deps.session ?? randomSession()
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  let queue: ActivityEvent[] = []
  let token: (() => Promise<string>) | undefined
  let timer = false
  let flushing: Promise<void> | null = null
  let lastScreen = ''

  // Today's count on this phone, so a stuck loop can't run up a bill.
  const day = () => deps.now().toISOString().slice(0, 10)
  const count = (): { day: string; n: number } => {
    try {
      const c = JSON.parse(deps.storage?.getItem(CAP_KEY) ?? 'null') as { day: string; n: number } | null
      return c && c.day === day() ? c : { day: day(), n: 0 }
    } catch {
      return { day: day(), n: 0 }
    }
  }
  const bump = () => {
    const c = count()
    try {
      deps.storage?.setItem(CAP_KEY, JSON.stringify({ day: c.day, n: c.n + 1 }))
    } catch {
      /* storage off: the api's rate limit still holds */
    }
  }

  const arm = () => {
    if (timer || !token) return
    timer = true
    setTimer(() => {
      timer = false
      void flush()
    }, FLUSH_MS)
  }

  async function sendAll() {
    while (queue.length && token) {
      const batch = queue.slice(0, BATCH_MAX)
      let r: PostResult
      try {
        r = await deps.post(batch, await token())
      } catch {
        r = 'retry'
      }
      if (r === 'retry') return arm()
      // Sent, or refused for good: either way these are done.
      queue = queue.slice(batch.length)
    }
  }
  function flush(): Promise<void> {
    flushing ??= sendAll().finally(() => {
      flushing = null
    })
    return flushing
  }

  return {
    track(name, props) {
      if (name === 'screen') {
        if (props.screen === lastScreen) return
        lastScreen = String(props.screen)
      }
      if (count().n >= DAILY_CAP) return
      bump()
      queue.push({ name, at: deps.now().toISOString(), session, props })
      if (queue.length > QUEUE_MAX) queue = queue.slice(-QUEUE_MAX)
      if (queue.length >= BATCH_MAX) void flush()
      else arm()
    },
    setUser(uid, t) {
      token = uid ? t : undefined
      // Signed out: what was queued was someone's; it isn't sent as anyone else.
      if (!uid) queue = []
      else void flush()
    },
    flush,
    queue: () => queue,
  }
}

let current: Activity | null = null

/** Records a product event, if activity is on (Firestore builds). Safe to call anywhere. */
export function track(name: ActivityName, props: ActivityProps = {}): void {
  current?.track(name, props)
}

/** The activity URL: VITE_ACTIVITY_URL, else the api behind Hosting's /api rewrite. */
export const ACTIVITY_URL = (import.meta.env.VITE_ACTIVITY_URL as string | undefined) || '/api/analytics/activity'

/** Turns activity on for this page: follows sign-in, sends on a timer and when the app is hidden. */
export function startActivity(opts: { firestore: boolean; replay: boolean }): void {
  if (!opts.firestore || opts.replay || current) return
  let storage: Storage | null = null
  try {
    storage = window.localStorage
  } catch {
    /* private mode: no daily cap kept across reloads */
  }
  const send = fetchPost(ACTIVITY_URL) as unknown as ActivityDeps['post']
  const a = createActivity({ post: send, now: () => new Date(), storage })
  current = a
  const hide = () => {
    if (document.visibilityState === 'hidden') void a.flush()
  }
  document.addEventListener('visibilitychange', hide)
  window.addEventListener('pagehide', () => void a.flush())
  void firebaseWorthLoading().then(() => Promise.all([import('../data/firebase.ts'), import('firebase/auth')])).then(([{ getFirebase }, { onAuthStateChanged }]) => {
    let opened = false
    onAuthStateChanged(getFirebase().auth, (u) => {
      a.setUser(u?.uid ?? null, u ? () => u.getIdToken() : undefined)
      if (u && !opened) {
        opened = true
        a.track('app_open', { installed: window.matchMedia?.('(display-mode: standalone)').matches ?? false, signedIn: !u.isAnonymous })
      }
    })
  }, () => {})
}

/** What a shared link is, by its path: studio, drill, circuit, event or board. */
export function shareWhat(url: string): 'studio' | 'drill' | 'circuit' | 'event' | 'board' | 'other' {
  let path = ''
  try {
    path = new URL(url, 'https://x.invalid').pathname
  } catch {
    return 'other'
  }
  if (path.startsWith('/u/') || path.startsWith('/s/')) return 'studio'
  if (path.startsWith('/c/')) return 'drill'
  if (path.startsWith('/circuits/') || path.startsWith('/ci/')) return 'circuit'
  if (path.startsWith('/e/')) return 'event'
  if (path.startsWith('/ranks') || path.startsWith('/b/') || path.startsWith('/boards')) return 'board'
  return 'other'
}

/** Screens as you move around: call with the router's location changes. */
export function trackScreen(pathname: string): void {
  track('screen', { screen: screenOf(pathname) })
}
