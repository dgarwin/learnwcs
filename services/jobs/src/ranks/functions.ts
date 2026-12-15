// The deployed Cloud Functions (2nd gen) for WS-RANKS:
//  - ranksOnSession: any write to users/{uid}/sessions/{id} recomputes that
//    person's day(s) and public/stats. Retried on failure; idempotent.
//  - ranksRun: HTTP, private. Cloud Scheduler calls it hourly as jobs-runtime
//    with an OIDC token (the `ranks-hourly` job) and it writes the boards.
import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onDocumentWritten } from 'firebase-functions/v2/firestore'
import { onRequest } from 'firebase-functions/v2/https'
import { SESSION_PATH, creditSession, runLeaderboards, sessionOf } from './job.ts'

const REGION = 'us-east4'
const SERVICE_ACCOUNT = 'jobs-runtime@' // the Firebase CLI fills in the project

const app = () => getApps()[0] ?? initializeApp()
const log = (e: Record<string, unknown>) => console.log(JSON.stringify(e))

export const ranksOnSession = onDocumentWritten(
  { document: SESSION_PATH, region: REGION, serviceAccount: SERVICE_ACCOUNT, retry: true },
  async (event) => {
    const r = await creditSession(
      getFirestore(app()), event.params.uid, sessionOf(event.data?.before), sessionOf(event.data?.after), new Date(),
    )
    if (r) log({ severity: 'INFO', message: 'ranks: session credited', uid: event.params.uid, days: r.days, days28: r.stats.days28 })
  },
)

export const ranksRun = onRequest(
  { region: REGION, serviceAccount: SERVICE_ACCOUNT, invoker: 'private', timeoutSeconds: 540, memory: '512MiB', maxInstances: 1, concurrency: 1 },
  async (_req, res) => {
    const stats = await runLeaderboards(getFirestore(app()), new Date(), log)
    res.json({ ok: true, ...stats })
  },
)
