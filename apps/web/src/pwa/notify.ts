// Pure helpers for notifications in the service worker, kept apart so they can
// be unit-tested without a worker.

/** What FCM puts in `notification.data` when its SDK shows a notification itself. */
interface FcmShown {
  FCM_MSG?: {
    data?: Record<string, string>
    fcmOptions?: { link?: string }
    notification?: { click_action?: string }
  }
}

/** Where a tapped notification should go: a same-origin URL from its data, or `/`. Other origins are refused. */
export function notificationUrl(data: unknown, origin: string): string {
  const d = (data ?? {}) as { url?: unknown; link?: unknown } & FcmShown
  const raw =
    (typeof d.url === 'string' && d.url) ||
    (typeof d.link === 'string' && d.link) ||
    d.FCM_MSG?.data?.url ||
    d.FCM_MSG?.fcmOptions?.link ||
    d.FCM_MSG?.notification?.click_action ||
    '/'
  try {
    const u = new URL(raw, origin)
    return u.origin === origin ? u.href : new URL('/', origin).href
  } catch {
    return new URL('/', origin).href
  }
}

export interface PushMessage {
  title: string
  options: NotificationOptions
}

/**
 * Turns a data-only FCM message ({title, body, url, tag}) into a notification.
 * Returns null for messages with a `notification` block: the FCM SDK shows those itself.
 */
export function messageToNotification(payload: {
  notification?: unknown
  data?: Record<string, string>
}): PushMessage | null {
  if (payload.notification) return null
  const d = payload.data ?? {}
  return {
    title: d.title || 'WCS Trainer',
    options: {
      body: d.body ?? '',
      icon: '/icons/icon-192.png',
      badge: '/icons/favicon-64.png',
      tag: d.tag || undefined,
      data: { url: d.url || '/' },
    },
  }
}
