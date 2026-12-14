// Helpers for the emulator suites: an Admin SDK app on the Firestore emulator
// and batch seeding of reminder users.
import { randomBytes } from 'node:crypto'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import type { ReminderStateDoc, SettingsDoc, UserDoc } from '@8bit/shared'
import { SEED } from '@8bit/shared'

export const hasEmulator = !!process.env.FIRESTORE_EMULATOR_HOST
export const projectId = process.env.GCLOUD_PROJECT ?? 'demo-8bitwcs'
export const rand = (n = 8) => randomBytes(n).toString('hex').slice(0, n)

export interface Harness {
  admin: App
  db: Firestore
  close(): Promise<void>
}
export function harness(): Harness {
  const admin = initializeApp({ projectId }, `jobs-test-${rand()}`)
  const db = getFirestore(admin)
  return { admin, db, close: () => deleteApp(admin) }
}

export const userDoc = (name: string): UserDoc => ({ ...SEED.users.u_maya, handle: `h_${rand(10)}`, displayName: name })

export interface SeedPerson {
  uid: string
  name?: string
  settings?: SettingsDoc
  state?: ReminderStateDoc
  friends?: string[]
}

/** Writes people in batches of 500 writes. */
export async function seedPeople(db: Firestore, people: SeedPerson[]): Promise<void> {
  let batch = db.batch()
  let n = 0
  const flush = async () => {
    if (n) await batch.commit()
    batch = db.batch()
    n = 0
  }
  const add = async (path: string, data: object) => {
    batch.set(db.doc(path), data)
    if (++n >= 500) await flush()
  }
  for (const p of people) {
    await add(`users/${p.uid}`, userDoc(p.name ?? p.uid))
    if (p.settings) await add(`users/${p.uid}/private/settings`, p.settings)
    if (p.state) await add(`users/${p.uid}/private/reminderState`, p.state)
    for (const f of p.friends ?? []) {
      const [a, b] = p.uid < f ? [p.uid, f] : [f, p.uid]
      await add(`friendships/${a}_${b}`, { a, b, via: 'qr', createdAt: SEED.now })
    }
  }
  await flush()
}
