// guestsRun: HTTP, private. Cloud Scheduler calls it daily as jobs-runtime
// with an OIDC token (the `guests-daily` job): deletes guest dancers (no
// sign-in) that haven't opened the app for 7 days (job.ts).
import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { onRequest } from 'firebase-functions/v2/https'
import { sweepGuests } from './job.ts'

const REGION = 'us-east4'
const SERVICE_ACCOUNT = 'jobs-runtime@' // the Firebase CLI fills in the project

const app = () => getApps()[0] ?? initializeApp()
const log = (e: Record<string, unknown>) => console.log(JSON.stringify(e))

export const guestsRun = onRequest(
  { region: REGION, serviceAccount: SERVICE_ACCOUNT, invoker: 'private', timeoutSeconds: 540, memory: '512MiB', maxInstances: 1, concurrency: 1 },
  async (_req, res) => {
    const auth = getAuth(app())
    const stats = await sweepGuests(getFirestore(app()), {
      listUsers: (n, t) => auth.listUsers(n, t),
      deleteUser: (uid) => auth.deleteUser(uid),
    }, new Date(), log)
    log({ severity: 'INFO', message: 'guests: swept', ...stats })
    res.json({ ok: true, ...stats })
  },
)
