// Firebase web config for push, read from VITE_FIREBASE_* at build time.
// Shared by the page (push.ts) and the service worker (sw.ts). When any
// required value is missing, push is off: `firebaseConfig` returns null and
// nothing Firebase is loaded or asked for.

export interface FirebaseWebConfig {
  apiKey: string
  authDomain?: string
  projectId: string
  storageBucket?: string
  messagingSenderId: string
  appId: string
}

export interface PushConfig {
  firebase: FirebaseWebConfig
  vapidKey: string
}

type Env = Record<string, unknown>

const str = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined)

/** The Firebase app config, or null when the required VITE_FIREBASE_* values aren't set. */
export function firebaseConfig(env: Env = import.meta.env): FirebaseWebConfig | null {
  const apiKey = str(env.VITE_FIREBASE_API_KEY)
  const projectId = str(env.VITE_FIREBASE_PROJECT_ID)
  const messagingSenderId = str(env.VITE_FIREBASE_MESSAGING_SENDER_ID)
  const appId = str(env.VITE_FIREBASE_APP_ID)
  if (!apiKey || !projectId || !messagingSenderId || !appId) return null
  return {
    apiKey,
    projectId,
    messagingSenderId,
    appId,
    authDomain: str(env.VITE_FIREBASE_AUTH_DOMAIN) ?? `${projectId}.firebaseapp.com`,
    storageBucket: str(env.VITE_FIREBASE_STORAGE_BUCKET),
  }
}

/** Everything web push needs (app config and the VAPID key), or null when push is off for this build. */
export function pushConfig(env: Env = import.meta.env): PushConfig | null {
  const firebase = firebaseConfig(env)
  const vapidKey = str(env.VITE_FIREBASE_VAPID_KEY)
  return firebase && vapidKey ? { firebase, vapidKey } : null
}
