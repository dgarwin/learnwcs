// The FCM push sender (Admin SDK). Reminders go out as data-only web pushes
// ({title, body, url, tag}); the app's service worker turns them into a
// notification (apps/web/src/pwa/notify.ts) and opens `url` on tap.
import type { Messaging } from 'firebase-admin/messaging'
import type { PushSender } from './job.ts'

/** FCM errors that mean the token will never work again. */
export const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
])

export function fcmSender(messaging: Messaging): PushSender {
  return {
    async send(tokens, msg) {
      if (tokens.length === 0) return { invalid: [], sent: 0 }
      const res = await messaging.sendEachForMulticast({
        tokens,
        data: { title: msg.title, body: msg.body, url: msg.url, tag: msg.tag },
        webpush: { headers: { Urgency: 'normal', TTL: String(12 * 3600) } },
      })
      const invalid: string[] = []
      res.responses.forEach((r, i) => {
        if (!r.success && r.error && DEAD_TOKEN_CODES.has(r.error.code)) invalid.push(tokens[i])
      })
      return { invalid, sent: res.successCount }
    },
  }
}
