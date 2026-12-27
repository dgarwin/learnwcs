import { useState, useSyncExternalStore } from 'react'
import { countVisit, installMode, installPromptStore, readEnvironment, rememberDismissed } from './install.ts'

// Start listening as soon as this module loads (main.tsx imports it), before
// Chrome fires beforeinstallprompt.
if (typeof window !== 'undefined') installPromptStore()

/** A gentle, dismissible "Add to home screen" card. Never during onboarding; a dismissal is remembered. */
export function InstallCard({ pathname }: { pathname: string }) {
  const s = installPromptStore()
  const event = useSyncExternalStore(s.subscribe, s.get, () => null)
  const [env, setEnv] = useState(() => ({ ...readEnvironment(), visits: countVisit() }))
  const mode = installMode({ ...env, pathname, hasPrompt: event !== null })
  if (!mode) return null

  const dismiss = () => {
    rememberDismissed()
    setEnv((e) => ({ ...e, dismissed: true }))
  }
  const install = async () => {
    const accepted = await s.prompt()
    if (!accepted) dismiss()
  }

  return (
    <div className="pwa-dock pwa-dock-tabs">
      <section className="pwa-card" aria-label="Add to home screen" data-testid="install-card" data-mode={mode}>
        <img className="pwa-card-icon pixelated" src="/icons/icon-192.png" alt="" width={40} height={40} />
        <div className="pwa-card-text">
          <p className="pwa-card-title">Add WCS Trainer to your home screen</p>
          {mode === 'prompt' ? (
            <p className="pwa-card-sub">Opens like an app, works offline, and can nudge you when friends add something.</p>
          ) : (
            <p className="pwa-card-sub">
              Tap <ShareGlyph /> <b>Share</b> in Safari, then <b>Add to Home Screen</b>.
            </p>
          )}
        </div>
        <div className="pwa-card-actions">
          {mode === 'prompt' && (
            <button type="button" className="btn pwa-btn-gold" onClick={() => void install()}>
              Add
            </button>
          )}
          <button type="button" className="btn" onClick={dismiss}>
            {mode === 'prompt' ? 'Not now' : 'Got it'}
          </button>
        </div>
      </section>
    </div>
  )
}

/** Safari's share icon (a box with an arrow up), in pixels. */
function ShareGlyph() {
  return (
    <svg className="pixel pwa-share" width={14} height={14} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M7 1h2v1h1v1h1v1H9v6H7V4H5V3h1V2h1zM2 6h3v2H4v6h8V8h-1V6h3v10H2z" fill="currentColor" />
    </svg>
  )
}
