// Loads the SEED world (packages/shared) into the Firebase emulators:
//
//   npm run emulators   # in one terminal
//   npm run seed        # in another
//
// It only ever talks to the emulators: it defaults FIRESTORE_EMULATOR_HOST and
// FIREBASE_AUTH_EMULATOR_HOST to the ports in firebase/firebase.json, and uses
// the demo-8bitwcs project, which has no live counterpart. Safe to rerun.
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { COLLECTIONS, SEED } from '@8bit/shared'
import { seedDocs } from './paths.ts'
import { starterCircuits, starterItems } from './starter.ts'

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8085'
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099'
const projectId = process.env.GCLOUD_PROJECT ?? 'demo-8bitwcs'
if (!projectId.startsWith('demo-')) throw new Error(`refusing to seed ${projectId}: only demo- projects (the emulator)`)

const app = initializeApp({ projectId }, 'seed')
const db = getFirestore(app)
const auth = getAuth(app)

// Auth users with the seed's uids. Every one signs in with password "password".
let usersMade = 0
for (const [uid, u] of Object.entries(SEED.users)) {
  try {
    await auth.createUser({ uid, email: `${u.handle}@example.test`, password: 'password', displayName: u.displayName })
    usersMade++
  } catch (err) {
    if ((err as { code?: string }).code !== 'auth/uid-already-exists') throw err
  }
}

// Every collection, validated with its schema, then the curriculum's starter drills.
const docs = seedDocs()
for (const d of docs) COLLECTIONS[d.collection].schema.parse(d.data)
const starters = Object.entries(starterItems()).map(([id, data]) => ({ path: `items/${id}`, data }))
const circuits = Object.entries(starterCircuits()).map(([id, data]) => ({ path: `circuits/${id}`, data }))
const all = [...docs, ...starters, ...circuits]
for (let i = 0; i < all.length; i += 400) {
  const batch = db.batch()
  for (const d of all.slice(i, i + 400)) batch.set(db.doc(d.path), d.data)
  await batch.commit()
}

console.log(JSON.stringify({
  severity: 'INFO',
  message: `seeded ${projectId}: ${Object.keys(SEED.users).length} users (${usersMade} new), ${docs.length} documents, ${starters.length} starter drills, ${circuits.length} starter circuits`,
}))
