/// <reference lib="webworker" />
// The service worker (built by vite-plugin-pwa with injectManifest into
// dist/sw.js). It precaches the app shell, serves app routes from it offline,
// shows offline.html for other navigations it can't reach, caches fonts and
// images at runtime, waits for the page to say SKIP_WAITING before taking over
// (the "Update available" toast), and handles FCM web push when the build has
// VITE_FIREBASE_* config.
import { initializeApp } from 'firebase/app'
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw'
import { CacheableResponsePlugin } from 'workbox-cacheable-response'
import { clientsClaim } from 'workbox-core'
import { ExpirationPlugin } from 'workbox-expiration'
import { cleanupOutdatedCaches, createHandlerBoundToURL, matchPrecache, precacheAndRoute } from 'workbox-precaching'
import { registerRoute } from 'workbox-routing'
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies'
import { firebaseConfig } from './config.ts'
import { isAppRoute } from './navigation.ts'
import { messageToNotification, notificationUrl } from './notify.ts'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null } | string> }

// ---- update flow: the new worker waits until the page asks it to take over ----
self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting()
})

// ---- app shell ----
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
// On first install, take control of open pages without a reload. Updates still
// wait for SKIP_WAITING, because a waiting worker doesn't activate until then.
clientsClaim()

const shell = createHandlerBoundToURL('index.html')
/**
 * A page load must never get a redirected response: the browser fails it
 * (ERR_FAILED). Hosting redirects /index.html to / (clean URLs), so when the
 * saved shell is missing and Workbox fetches index.html itself, the answer is
 * a redirect. Strip that, and if the shell fails at all, ask for the page
 * itself (hosting rewrites every app path to the app), else the offline page.
 */
async function unredirect(res: Response): Promise<Response> {
  if (!res.redirected) return res
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers })
}
registerRoute(
  ({ request, url }) => request.mode === 'navigate' && url.origin === self.location.origin && isAppRoute(url.pathname),
  async (options) => {
    try {
      const res = await shell(options)
      if (res.ok) return await unredirect(res)
    } catch {
      // fall through to the network
    }
    try {
      return await unredirect(await fetch(options.request))
    } catch {
      return (await matchPrecache('offline.html')) ?? Response.error()
    }
  },
)

// Other navigations (unknown paths, /og/…): the network, else the offline page.
registerRoute(
  ({ request }) => request.mode === 'navigate',
  async ({ request }) => {
    try {
      return await unredirect(await fetch(request))
    } catch {
      return (await matchPrecache('offline.html')) ?? Response.error()
    }
  },
)

// ---- runtime caches ----
const ok = new CacheableResponsePlugin({ statuses: [0, 200] })
registerRoute(
  ({ request }) => request.destination === 'font',
  new CacheFirst({
    cacheName: 'fonts',
    plugins: [ok, new ExpirationPlugin({ maxEntries: 40, maxAgeSeconds: 365 * 24 * 3600 })],
  }),
)
registerRoute(
  ({ request }) => request.destination === 'image',
  new StaleWhileRevalidate({
    cacheName: 'images',
    plugins: [ok, new ExpirationPlugin({ maxEntries: 120, maxAgeSeconds: 30 * 24 * 3600, purgeOnQuotaError: true })],
  }),
)

// ---- push ----
// Registered before Firebase so it runs first for every notification, including
// ones the FCM SDK shows itself; stopImmediatePropagation keeps the SDK's own
// click handler from opening a second window.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.stopImmediatePropagation()
  const url = notificationUrl(event.notification.data, self.location.origin)
  event.waitUntil(openOrFocus(url))
})

async function openOrFocus(url: string) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const same = windows.find((w) => w.url === url)
  if (same) return same.focus()
  const any = windows[0]
  if (any) {
    const moved = await any.navigate(url).catch(() => null)
    return (moved ?? any).focus()
  }
  return self.clients.openWindow(url)
}

const fb = firebaseConfig(import.meta.env)
if (fb) {
  try {
    const messaging = getMessaging(initializeApp(fb))
    onBackgroundMessage(messaging, (payload) => {
      const n = messageToNotification(payload)
      if (n) void self.registration.showNotification(n.title, n.options)
    })
  } catch (err) {
    console.warn('push: Firebase messaging could not start in the service worker', err)
  }
}
