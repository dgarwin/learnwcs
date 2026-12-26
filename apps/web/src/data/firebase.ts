// The Firebase app, Auth and Firestore for VITE_DATA=firestore. Only
// firestore.ts imports this, and select.ts loads that lazily, so the fake
// build never downloads Firebase.
//
// Config comes from VITE_FIREBASE_* at build time. With VITE_USE_EMULATORS=1
// it talks to the local emulators (npm run emulators) instead, on the ports
// in firebase.json unless VITE_AUTH_EMULATOR_URL or
// VITE_FIRESTORE_EMULATOR_HOST say otherwise.
import { markFirebaseLoaded } from './storedSession.ts'
import { getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app'
import { browserLocalPersistence, connectAuthEmulator, getAuth, indexedDBLocalPersistence, initializeAuth, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore, type Firestore } from 'firebase/firestore'
import type { AppCheck } from 'firebase/app-check'
import { startAppCheck } from './appCheck.ts'

export interface FirebaseHandles {
  app: FirebaseApp
  auth: Auth
  db: Firestore
  /** WS-LAUNCH: set when VITE_RECAPTCHA_ENTERPRISE_SITE_KEY is. */
  appCheck?: AppCheck
}

type Env = Record<string, string | boolean | undefined>

export function emulatorsOn(env: Env = import.meta.env): boolean {
  return env.VITE_USE_EMULATORS === '1' || env.VITE_USE_EMULATORS === 'true'
}

export function firebaseConfig(env: Env = import.meta.env): FirebaseOptions {
  const s = (k: string) => (typeof env[k] === 'string' && env[k] ? (env[k] as string) : undefined)
  const emu = emulatorsOn(env)
  return {
    apiKey: s('VITE_FIREBASE_API_KEY') ?? (emu ? 'demo-api-key' : undefined),
    authDomain: s('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: s('VITE_FIREBASE_PROJECT_ID') ?? (emu ? 'demo-8bitwcs' : undefined),
    appId: s('VITE_FIREBASE_APP_ID'),
    messagingSenderId: s('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    storageBucket: s('VITE_FIREBASE_STORAGE_BUCKET'),
  }
}

// Loaded for real now: the background watchers waiting on firebaseWorthLoading() can start.
markFirebaseLoaded()

let handles: FirebaseHandles | undefined

/** The one Firebase app for this page, created on first use. */
export function getFirebase(env: Env = import.meta.env): FirebaseHandles {
  if (handles) return handles
  // Push (src/pwa/fcm.ts) may have made the default app already: share it.
  const app = getApps()[0] ?? initializeApp(firebaseConfig(env))
  // WS-LAUNCH: App Check first, so Firestore and the api calls carry its token.
  const appCheck = emulatorsOn(env) ? undefined : startAppCheck(app, env)
  // Opens fast: no popup resolver here, so starting the app doesn't load Google's
  // sign-in iframe and script; Google sign-in passes it (onboarding/authFirebase.ts).
  let auth: Auth
  try {
    auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
  } catch {
    auth = getAuth(app)
  }
  // ignoreUndefinedProperties: optional fields left undefined are simply not written.
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true })
  if (emulatorsOn(env)) {
    connectAuthEmulator(auth, (env.VITE_AUTH_EMULATOR_URL as string) || 'http://127.0.0.1:9099', { disableWarnings: true })
    const [host, port] = ((env.VITE_FIRESTORE_EMULATOR_HOST as string) || '127.0.0.1:8085').split(':')
    connectFirestoreEmulator(db, host, Number(port))
  }
  handles = { app, auth, db, appCheck }
  return handles
}
