import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

/** The first thing a new dancer sees on Train: what the tutorial is, and Let's go. */
export function TutorialWelcome({ onClose }: { onClose: () => void }) {
  const id = useId()
  const go = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    go.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      // One button: focus stays on it.
      if (e.key === 'Tab') { e.preventDefault(); go.current?.focus() }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  return createPortal(
    <div className="info-scrim">
      <div className="info-modal tutorial-welcome" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} data-testid="tutorial-welcome">
        <h2 id={`${id}-t`} className="info-modal-title">Congratulations!</h2>
        <div id={`${id}-d`} className="info-modal-body">
          <p>You’re taking steps to grow your dance.</p>
          <p>We’ll guide you through the app over 5 minutes, to level up your practice.</p>
          <p><b className="tutorial-text">Tap the glowing buttons and text to go through the tutorial!</b></p>
        </div>
        <button ref={go} type="button" className="btn btn-primary btn-block tutorial-glow" onClick={onClose} data-testid="tutorial-welcome-go">Let’s go</button>
      </div>
    </div>,
    document.body,
  )
}
