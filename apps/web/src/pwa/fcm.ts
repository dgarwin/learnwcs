// The Firebase part of enablePush, in its own module so it is only loaded
// (with the Firebase SDK) when someone turns push on. Never import this
// statically from app code: push.ts imports it with import().
import { getApps, initializeApp } from 'firebase/app'
import { getMessaging, getToken, isSupported } from 'firebase/messaging'
import type { PushConfig } from './config.ts'

/** An FCM registration token for this browser, or null when FCM can't run here. */
export async function fetchFcmToken(cfg: PushConfig, registration: ServiceWorkerRegistration): Promise<string | null> {
  if (!(await isSupported())) return null
  const app = getApps()[0] ?? initializeApp(cfg.firebase)
  const token = await getToken(getMessaging(app), { vapidKey: cfg.vapidKey, serviceWorkerRegistration: registration })
  return token || null
}
