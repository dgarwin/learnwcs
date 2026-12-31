// Helpers for the emulator suites: an Admin SDK app on the emulator, test
// users made through the Auth emulator's REST API, and an api app wired to both.
import { randomBytes } from 'node:crypto'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { expect } from 'vitest'
import { ApiError, SEED } from '@8bit/shared'
import type { UserDoc } from '@8bit/shared'
import { createApp } from '../src/app.ts'
import type { DepsInput } from '../src/deps.ts'

export const hasEmulator = !!process.env.FIRESTORE_EMULATOR_HOST && !!process.env.FIREBASE_AUTH_EMULATOR_HOST
export const projectId = process.env.GCLOUD_PROJECT ?? 'demo-8bitwcs'

export const rand = (n = 8) => randomBytes(n).toString('hex').slice(0, n)
/** A handle no other test uses. */
export const uniqueHandle = (prefix = 't') => `${prefix}_${rand(10)}`

export interface TestUser {
  uid: string
  idToken: string
  email: string
  password: string
}

/** A new user, made with the Auth emulator's REST API (accounts:signUp). */
export async function signUp(): Promise<TestUser> {
  const email = `${rand(12)}@example.test`
  const password = `pw-${rand(12)}`
  const res = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) },
  )
  if (!res.ok) throw new Error(`signUp failed: ${res.status} ${await res.text()}`)
  const body = (await res.json()) as { localId: string; idToken: string }
  return { uid: body.localId, idToken: body.idToken, email, password }
}

export interface Harness {
  admin: App
  db: Firestore
  app: ReturnType<typeof createApp>
  close(): Promise<void>
}

export function harness(over: DepsInput = {}): Harness {
  const admin = initializeApp({ projectId }, `api-test-${rand()}`)
  const db = getFirestore(admin)
  const app = createApp({
    db,
    auth: getAuth(admin),
    log: () => {},
    rateLimit: { capacity: 1000, refillPerSec: 100 },
    now: () => new Date(SEED.now),
    // Never the real model in tests.
    smartModel: null,
    ...over,
  })
  return { admin, db, app, close: () => deleteApp(admin) }
}

export function call(h: Harness, method: string, path: string, opts: { token?: string; body?: unknown } = {}) {
  return h.app.request(path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  })
}

/** Asserts the status and that the body matches the shared ApiError schema. */
export async function expectError(res: Response, status: number, code: ApiError['error']['code']) {
  const body = (await res.json()) as unknown
  expect(res.status, JSON.stringify(body)).toBe(status)
  const parsed = ApiError.safeParse(body)
  expect(parsed.success, JSON.stringify(body)).toBe(true)
  expect((body as ApiError).error.code).toBe(code)
  return body as ApiError
}

export const profileFor = (handle: string, over: Partial<UserDoc> = {}): UserDoc => ({
  ...SEED.users.u_maya, handle, displayName: `Dancer ${handle}`, createdAt: SEED.now, ...over,
})

/** A user with a claimed handle and a saved profile (written with the Admin SDK). */
export async function dancer(h: Harness, over: Partial<UserDoc> = {}) {
  const user = await signUp()
  const handle = uniqueHandle('d')
  await h.db.doc(`handles/${handle}`).set({ uid: user.uid })
  await h.db.doc(`users/${user.uid}`).set(profileFor(handle, over))
  return { ...user, handle }
}
