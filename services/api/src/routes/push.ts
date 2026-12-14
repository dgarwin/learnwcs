// POST /push/register {token}: keeps up to the 10 newest FCM tokens.
import { Hono } from 'hono'
import { PushRegisterReq } from '@8bit/shared'
import type { SettingsDoc } from '@8bit/shared'
import { body, type Env } from '../http.ts'

export const MAX_PUSH_TOKENS = 10

/** Settings for someone who has never saved any: reminders off until they choose. */
export function defaultSettings(): SettingsDoc {
  return {
    pushTokens: [],
    reminders: { push: false, days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], time: '18:30', tz: 'UTC' },
    locationConsent: false,
  }
}

export const pushRoutes = new Hono<Env>().post('/push/register', async (c) => {
  const { token } = await body(c, PushRegisterReq)
  const uid = c.get('uid')
  const { db } = c.var.deps
  const ref = db.doc(`users/${uid}/private/settings`)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) {
      tx.create(ref, { ...defaultSettings(), pushTokens: [token] })
      return
    }
    const prev = snap.get('pushTokens')
    const tokens = (Array.isArray(prev) ? (prev as string[]) : []).filter((t) => t !== token)
    tx.update(ref, { pushTokens: [...tokens, token].slice(-MAX_PUSH_TOKENS) })
  })
  return c.json({ ok: true as const })
})
