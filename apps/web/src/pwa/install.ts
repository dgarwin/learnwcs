// The "Add to home screen" card: when to show it, and capturing Chrome's
// beforeinstallprompt so the card can trigger the real prompt later.
import { isIosSafari, isStandalone } from './platform.ts'

export const INSTALL_DISMISSED_KEY = '8bit.install.dismissed'
export const VISITS_KEY = '8bit.visits'
const VISIT_COUNTED_KEY = '8bit.visit.counted'

/** The card shows only on these tab roots, and only from the second visit: gentle, and never during onboarding. */
export const INSTALL_PATHS = ['/', '/train', '/ranks']
export const MIN_VISITS = 2

/** Chrome's install prompt event (not in lib.dom). */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>
}

export type InstallMode = 'prompt' | 'ios' | null

export interface InstallState {
  pathname: string
  dismissed: boolean
  standalone: boolean
  visits: number
  /** A beforeinstallprompt event was captured. */
  hasPrompt: boolean
  iosSafari: boolean
}

/** Onboarding and the landing page a shared link opens: never interrupt these. */
export function isOnboardingPath(pathname: string): boolean {
  return /^\/(start|u|login)(\/|$)/.test(pathname)
}

/** Which card to show, if any. */
export function installMode(s: InstallState): InstallMode {
  if (s.dismissed || s.standalone || s.visits < MIN_VISITS) return null
  if (isOnboardingPath(s.pathname) || !INSTALL_PATHS.includes(s.pathname)) return null
  if (s.hasPrompt) return 'prompt'
  if (s.iosSafari) return 'ios'
  return null
}

/** Storage that never throws (private mode, blocked storage). */
function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn()
  } catch {
    return fallback
  }
}

export function isDismissed(storage: Storage = localStorage): boolean {
  return safe(() => storage.getItem(INSTALL_DISMISSED_KEY) === '1', false)
}
export function rememberDismissed(storage: Storage = localStorage): void {
  safe(() => storage.setItem(INSTALL_DISMISSED_KEY, '1'), undefined)
}

/** Counts this visit once per tab session (reloads don't count) and returns the total. */
export function countVisit(storage: Storage = localStorage, session: Storage = sessionStorage): number {
  return safe(() => {
    let n = Number(storage.getItem(VISITS_KEY)) || 0
    if (session.getItem(VISIT_COUNTED_KEY) !== '1') {
      n += 1
      storage.setItem(VISITS_KEY, String(n))
      session.setItem(VISIT_COUNTED_KEY, '1')
    }
    return n
  }, 0)
}

/** Holds the captured beforeinstallprompt event, for useSyncExternalStore. */
export interface InstallPromptStore {
  subscribe(fn: () => void): () => void
  get(): BeforeInstallPromptEvent | null
  /** Shows the browser's prompt. Resolves true if the user accepted. The event can only be used once. */
  prompt(): Promise<boolean>
}

export function createInstallPromptStore(target: Window = window): InstallPromptStore {
  let event: BeforeInstallPromptEvent | null = null
  const subs = new Set<() => void>()
  const set = (e: BeforeInstallPromptEvent | null) => {
    event = e
    subs.forEach((fn) => fn())
  }
  target.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // keep Chrome's own mini-infobar away; our card asks instead
    set(e as BeforeInstallPromptEvent)
  })
  target.addEventListener('appinstalled', () => set(null))
  return {
    subscribe(fn) {
      subs.add(fn)
      return () => subs.delete(fn)
    },
    get: () => event,
    async prompt() {
      const e = event
      if (!e) return false
      set(null)
      await e.prompt()
      const choice = await e.userChoice
      return choice.outcome === 'accepted'
    },
  }
}

let shared: InstallPromptStore | null = null
/** The page's one store, created on first use. */
export function installPromptStore(): InstallPromptStore {
  shared ??= createInstallPromptStore()
  return shared
}

/** The page's environment for installMode, minus the route and the captured prompt. */
export function readEnvironment(w: Window = window) {
  return {
    dismissed: isDismissed(),
    standalone: isStandalone(w),
    iosSafari: isIosSafari(w.navigator.userAgent, w.navigator.maxTouchPoints),
  }
}
