// discoverRun: HTTP, private. Cloud Scheduler calls it daily as jobs-runtime
// with an OIDC token (the `discover-daily` job): counts Discover's Top drills
// (job.ts), and keeps public drills' and collections' owner names right.
import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onRequest } from 'firebase-functions/v2/https'
import { countTop, fillOwnerNames } from './job.ts'

const REGION = 'us-east4'
const SERVICE_ACCOUNT = 'jobs-runtime@' // the Firebase CLI fills in the project

const app = () => getApps()[0] ?? initializeApp()

export const discoverRun = onRequest(
  { region: REGION, serviceAccount: SERVICE_ACCOUNT, invoker: 'private', timeoutSeconds: 540, memory: '512MiB', maxInstances: 1, concurrency: 1 },
  async (_req, res) => {
    const db = getFirestore(app())
    const stats = { ...(await countTop(db, new Date())), ...(await fillOwnerNames(db)) }
    console.log(JSON.stringify({ severity: 'INFO', message: 'discover: counted', ...stats }))
    res.json({ ok: true, ...stats })
  },
)
