// The deployed Cloud Functions (2nd gen) for reminders:
//  - remindersRun: HTTP, private. Cloud Scheduler (infra/modules/scheduler,
//    every 15 minutes) calls it as jobs-runtime with an OIDC token.
//  - remindersOnPresence: an app open (users/{uid}/private/presence) starts
//    a fresh schedule.
//  - remindersOnSettings: turning push on, or changing days, time or zone,
//    starts a fresh schedule; turning push off parks it.
import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { onDocumentWritten } from 'firebase-functions/v2/firestore'
import { onRequest } from 'firebase-functions/v2/https'
import { SettingsDoc } from '@8bit/shared'
import { firestoreStore } from './firestore.ts'
import { fcmSender } from './fcm.ts'
import { handleOpened, handleSettingsWritten, runReminders } from './job.ts'
import { PRESENCE_PATH, SETTINGS_PATH } from './presence.ts'

const REGION = 'us-east4'
const SERVICE_ACCOUNT = 'jobs-runtime@' // the Firebase CLI fills in the project

const app = () => getApps()[0] ?? initializeApp()
const log = (e: Record<string, unknown>) => console.log(JSON.stringify(e))

export const remindersRun = onRequest(
  { region: REGION, serviceAccount: SERVICE_ACCOUNT, invoker: 'private', timeoutSeconds: 540, memory: '512MiB', maxInstances: 1, concurrency: 1 },
  async (_req, res) => {
    const db = getFirestore(app())
    const stats = await runReminders({
      store: firestoreStore(db, log),
      sender: fcmSender(getMessaging(app())),
      now: () => new Date(),
      log,
    })
    res.json({ ok: true, ...stats })
  },
)

export const remindersOnPresence = onDocumentWritten(
  { document: PRESENCE_PATH, region: REGION, serviceAccount: SERVICE_ACCOUNT },
  async (event) => {
    if (!event.data?.after.exists) return
    await handleOpened(firestoreStore(getFirestore(app()), log), event.params.uid, new Date(event.time))
  },
)

const settingsOf = (snap: { exists: boolean; data(): unknown } | undefined) => {
  if (!snap?.exists) return null
  const p = SettingsDoc.safeParse(snap.data())
  return p.success ? p.data : null
}

export const remindersOnSettings = onDocumentWritten(
  { document: SETTINGS_PATH, region: REGION, serviceAccount: SERVICE_ACCOUNT },
  async (event) => {
    const change = await handleSettingsWritten(
      firestoreStore(getFirestore(app()), log), event.params.uid,
      settingsOf(event.data?.before), settingsOf(event.data?.after), new Date(event.time),
    )
    if (change) log({ severity: 'INFO', message: `reminders: settings change → ${change}`, uid: event.params.uid })
  },
)
