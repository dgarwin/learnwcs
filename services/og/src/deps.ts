// What the og service needs from outside. Tests inject a store (the emulator
// or the in-memory SEED world) and a shell; production defaults to
// firebase-admin with Application Default Credentials and fetches the app's
// index.html from Hosting.
import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { fetchShell, type ShellSource } from './shell.ts'
import { firestoreStore, type Store } from './store.ts'

export interface LogEntry {
  severity: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR'
  message: string
  [key: string]: unknown
}

export interface Deps {
  store: Store
  /** The app's index.html, or undefined when it can't be had. */
  shell: ShellSource
  /** The public origin for og:url, og:image and QR codes, e.g. https://trainwcs.com */
  origin: string
  log: (entry: LogEntry) => void
  version: string
  /** How many rendered PNGs to keep in memory. */
  cacheSize: number
  /** The clock (the Me picture's day). */
  now: () => Date
}

export type DepsInput = Partial<Deps>

export function jsonLog(entry: LogEntry) {
  console.log(JSON.stringify(entry))
}

let store: Store | undefined

/** firestoreStore over the default firebase-admin app, made on first use so /healthz needs no credentials. */
export function adminStore(): Store {
  if (!store) {
    const projectId = process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCLOUD_PROJECT
    const app = getApps()[0] ?? initializeApp(projectId ? { projectId } : undefined)
    store = firestoreStore(getFirestore(app))
  }
  return store
}

export function resolveDeps(input: DepsInput): Deps {
  const origin = (input.origin ?? process.env.PUBLIC_ORIGIN ?? 'https://trainwcs.com').replace(/\/+$/, '')
  return {
    get store() {
      return input.store ?? adminStore()
    },
    shell: input.shell ?? fetchShell(process.env.SHELL_URL ?? `${origin}/`),
    origin,
    log: input.log ?? jsonLog,
    version: input.version ?? process.env.K_REVISION ?? 'dev',
    cacheSize: input.cacheSize ?? 64,
    now: input.now ?? (() => new Date()),
  }
}
