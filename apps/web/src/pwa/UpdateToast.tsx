import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

const HOUR = 60 * 60 * 1000

/**
 * Registers the service worker, and when a new version is waiting shows
 * "Update available". Tapping it tells the new worker to take over
 * (SKIP_WAITING) and reloads into the new version, in an installed app or a
 * browser tab alike. If nobody taps it, the
 * update applies itself the next time the app goes to the background, so a
 * phone never keeps running an old build for days.
 */
export function UpdateToast() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // An app left open for days still hears about new deploys.
      if (registration) {
        const check = () => {
          if (document.visibilityState === 'visible' && navigator.onLine) void registration.update().catch(() => {})
        }
        setInterval(check, HOUR)
        // Coming back to the app is when a new deploy matters most.
        document.addEventListener('visibilitychange', check)
      }
    },
    onRegisterError(err) {
      console.warn('Service worker registration failed', err)
    },
  })
  useEffect(() => {
    if (!needRefresh) return
    const applyWhenHidden = () => {
      if (document.visibilityState === 'hidden') void updateServiceWorker(true)
    }
    document.addEventListener('visibilitychange', applyWhenHidden)
    return () => document.removeEventListener('visibilitychange', applyWhenHidden)
  }, [needRefresh, updateServiceWorker])

  if (!needRefresh) return null
  // The plugin reloads only a page that had a worker when it opened; a first
  // visit or a hard refresh (common in a browser tab) would sit on the old
  // version. So reload as soon as the new worker takes over, or after a few
  // seconds if it never does (another tab already applied it).
  const apply = () => {
    let gone = false
    const reload = () => {
      if (gone) return
      gone = true
      window.location.reload()
    }
    navigator.serviceWorker?.addEventListener('controllerchange', reload, { once: true })
    setTimeout(reload, 3000)
    void updateServiceWorker(true)
  }
  return (
    <div className="pwa-dock pwa-dock-top" data-testid="update-toast">
      <button type="button" className="pwa-toast" onClick={apply}>
        <span className="pwa-toast-title">Update available</span>
        <span className="pwa-toast-sub">Tap to reload</span>
      </button>
    </div>
  )
}
