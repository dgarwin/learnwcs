import { useRegisterSW } from 'virtual:pwa-register/react'

const HOUR = 60 * 60 * 1000

/**
 * Registers the service worker, and when a new version is waiting shows
 * "Update available". Tapping it tells the new worker to take over
 * (SKIP_WAITING) and reloads into the new version.
 */
export function UpdateToast() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // An app left open for days still hears about new deploys.
      if (registration) {
        setInterval(() => {
          if (document.visibilityState === 'visible' && navigator.onLine) void registration.update().catch(() => {})
        }, HOUR)
      }
    },
    onRegisterError(err) {
      console.warn('Service worker registration failed', err)
    },
  })
  if (!needRefresh) return null
  return (
    <div className="pwa-dock pwa-dock-top" data-testid="update-toast">
      <button type="button" className="pwa-toast" onClick={() => void updateServiceWorker(true)}>
        <span className="pwa-toast-title">Update available</span>
        <span className="pwa-toast-sub">Tap to reload</span>
      </button>
    </div>
  )
}
