// Sending the poke push. The api sends it straight away through
// firebase-admin/messaging (no jobs hop: a poke is one message, sent while the
// request is open). Tests inject their own sender through createApp({ push }).
import { getApps, initializeApp } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'

/** A data-only message, the shape the service worker shows (src/pwa/sw.ts). */
export interface PushMessage {
  title: string
  body: string
  /** Same-origin path to open on tap. */
  url: string
  /** Notifications with the same tag replace each other. */
  tag: string
}

export interface PushSender {
  /** Sends to every token. Resolves with the tokens FCM says are dead, so the caller can prune them. */
  send(tokens: string[], msg: PushMessage): Promise<{ invalid: string[] }>
}

/** FCM's answers that mean a token will never work again. */
const DEAD = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
])

export function fcmSender(): PushSender {
  return {
    async send(tokens, msg) {
      if (tokens.length === 0) return { invalid: [] }
      const app = getApps()[0] ?? initializeApp()
      const res = await getMessaging(app).sendEachForMulticast({
        tokens,
        data: { title: msg.title, body: msg.body, url: msg.url, tag: msg.tag },
        webpush: { headers: { Urgency: 'normal', TTL: String(6 * 3600) } },
      })
      const invalid: string[] = []
      res.responses.forEach((r, i) => {
        if (!r.success && r.error && DEAD.has(r.error.code)) invalid.push(tokens[i])
      })
      return { invalid }
    },
  }
}
