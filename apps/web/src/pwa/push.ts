// Turning on web push. enablePush asks for Notification permission, so it
// must only run from a user's tap (the Reminders push toggle), never on load.
// Firebase is loaded lazily (./fcm.ts) so it costs nothing until then.
import { pushConfig, type PushConfig } from './config.ts'
import { isIos, isStandalone } from './platform.ts'

export type PushError =
  /** This build has no VITE_FIREBASE_* config: push is off. */
  | 'not-configured'
  /** The browser has no Notification, service worker or Push API, or FCM says it can't run. */
  | 'unsupported'
  /** iOS only delivers web push to an app added to the Home Screen. */
  | 'needs-install'
  /** The user said no (or blocked notifications earlier). */
  | 'denied'
  /** Getting or saving the token failed. */
  | 'failed'

export type PushResult = { token: string } | { error: PushError; detail?: string }

export interface PushDeps {
  config: PushConfig | null
  /** Notification permission now, and the prompt. */
  permission: () => NotificationPermission
  requestPermission: () => Promise<NotificationPermission>
  supported: () => boolean
  needsInstall: () => boolean
  /** The app's service worker registration (the one sw.ts runs in). */
  registration: () => Promise<ServiceWorkerRegistration>
  fetchToken: (cfg: PushConfig, reg: ServiceWorkerRegistration) => Promise<string | null>
}

const SW_READY_MS = 10_000

function defaultDeps(): PushDeps {
  return {
    config: pushConfig(),
    permission: () => Notification.permission,
    requestPermission: () => Notification.requestPermission(),
    supported: () =>
      typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window,
    needsInstall: () => isIos(navigator.userAgent, navigator.maxTouchPoints) && !isStandalone(),
    registration: () =>
      Promise.race([
        navigator.serviceWorker.ready,
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('no service worker')), SW_READY_MS)),
      ]),
    fetchToken: async (cfg, reg) => (await import('./fcm.ts')).fetchFcmToken(cfg, reg),
  }
}

/** Is push possible in this build and browser at all (before asking anything)? */
export function pushAvailability(deps: Partial<PushDeps> = {}): 'ok' | PushError {
  const d = { ...defaultDeps(), ...deps }
  if (!d.config) return 'not-configured'
  if (d.needsInstall()) return 'needs-install'
  if (!d.supported()) return 'unsupported'
  if (d.permission() === 'denied') return 'denied'
  return 'ok'
}

/**
 * Asks for notification permission, gets this browser's FCM token and saves it
 * with `register` (DataClient.registerPush through useRegisterPush).
 * Resolves with the token or an error; it never throws.
 */
export async function enablePush(register: (token: string) => Promise<unknown>, deps: Partial<PushDeps> = {}): Promise<PushResult> {
  const d = { ...defaultDeps(), ...deps }
  const available = pushAvailability(d)
  if (available !== 'ok') return { error: available }
  try {
    const permission = d.permission() === 'granted' ? 'granted' : await d.requestPermission()
    if (permission !== 'granted') return { error: 'denied' }
    const token = await d.fetchToken(d.config!, await d.registration())
    if (!token) return { error: 'unsupported' }
    await register(token)
    return { token }
  } catch (err) {
    return { error: 'failed', detail: err instanceof Error ? err.message : String(err) }
  }
}

/** A short, friendly line for each error, for the Reminders screen. */
export function pushErrorMessage(error: PushError): string {
  switch (error) {
    case 'not-configured':
      return 'Push isn’t switched on for this version of the app yet.'
    case 'unsupported':
      return 'This browser can’t receive push notifications.'
    case 'needs-install':
      return 'On iPhone, add WCS Trainer to your Home Screen first (Share, then “Add to Home Screen”), then turn this on from there.'
    case 'denied':
      return 'Notifications are blocked. You can allow them in your browser’s site settings.'
    case 'failed':
      return 'Couldn’t turn on push just now. Please try again.'
  }
}
