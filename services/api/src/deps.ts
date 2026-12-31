// What the app needs from the outside world. Tests inject emulator-backed (or
// fake) instances; in production the defaults come from firebase-admin with
// Application Default Credentials. FIRESTORE_EMULATOR_HOST and
// FIREBASE_AUTH_EMULATOR_HOST point the defaults at the emulator.
import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { getAppCheck } from 'firebase-admin/app-check'
import type { AnalyticsDeps } from './routes/analyticsSink.ts'
import type { SmartModel } from './smart/model.ts'

export interface TokenVerifier {
  verifyIdToken(token: string): Promise<Pick<DecodedIdToken, 'uid'>>
  /** WS-LAUNCH: DELETE /account removes the Auth user too, when the verifier can. */
  deleteUser?(uid: string): Promise<void>
}

/** WS-LAUNCH: firebase-admin's App Check verifier, or a test double. */
export interface AppCheckVerifier {
  verifyToken(token: string): Promise<unknown>
}

export interface LogEntry {
  severity: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR'
  message: string
  [key: string]: unknown
}

export interface RateLimit {
  /** Bucket size: the most requests a caller can make in a burst. */
  capacity: number
  /** Tokens added back per second. */
  refillPerSec: number
}

export interface Deps {
  db: Firestore
  auth: TokenVerifier
  /** The clock, for createdAt fields. */
  now: () => Date
  log: (entry: LogEntry) => void
  rateLimit: RateLimit
  version: string
  /** WS-ANALYTICS: POST /analytics's sink and once-per-user ledger. Default: defaultAnalyticsDeps. */
  analytics: AnalyticsDeps
  /** WS-LAUNCH: refuse requests without a valid App Check token. Default: REQUIRE_APP_CHECK=true. */
  requireAppCheck: boolean
  /** WS-LAUNCH: verifies App Check tokens. Default: firebase-admin/app-check. */
  appCheck: AppCheckVerifier
  /** Outside requests (Spotify's song names). Default: fetch. */
  fetch: typeof fetch
  /** Smart training's model. Default: Claude, signed in with Workload Identity Federation when ANTHROPIC_FEDERATION_RULE_ID and ANTHROPIC_ORGANIZATION_ID are set; null: the word match. */
  smartModel: SmartModel | null
}

/** Like Deps, but analytics may be given in part (e.g. only a memory sink). */
export type DepsInput = Partial<Omit<Deps, 'analytics'>> & {
  analytics?: Partial<AnalyticsDeps>
  /** WS-LAUNCH: the bucket for abusable writes. Default 10, then one every 30 s. */
  strictRateLimit?: RateLimit
}

/** One JSON object per line on stdout: Cloud Logging reads `severity` and `message`. */
export function jsonLog(entry: LogEntry) {
  console.log(JSON.stringify(entry))
}

let admin: { db: Firestore; auth: TokenVerifier; appCheck: AppCheckVerifier } | undefined

/** The firebase-admin default app, created on first use so /healthz never needs credentials. */
export function adminDeps() {
  if (!admin) {
    const projectId = process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCLOUD_PROJECT
    const app = getApps()[0] ?? initializeApp(projectId ? { projectId } : undefined)
    admin = { db: getFirestore(app), auth: getAuth(app), appCheck: getAppCheck(app) }
  }
  return admin
}
