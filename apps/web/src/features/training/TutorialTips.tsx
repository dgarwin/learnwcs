import { useEffect, useState } from 'react'

const EVERY_MS = 2200

/**
 * The tutorial's tips: they pop up one after another, a couple of seconds
 * apart, over the screen, saying what's going on. A new `step` starts its
 * tips again. Taps go through them, to the screen below.
 */
export function TutorialTips({ step, tips }: { step: string; tips: readonly string[] }) {
  const [shown, setShown] = useState({ step, n: 1 })
  const n = shown.step === step ? shown.n : 1
  useEffect(() => {
    if (n >= tips.length) return
    const t = setTimeout(() => setShown({ step, n: n + 1 }), EVERY_MS)
    return () => clearTimeout(t)
  }, [step, n, tips.length])
  return (
    <div className="tutorial-tips" role="status" aria-live="polite" data-testid="tutorial-tips" data-step={step}>
      {tips.slice(0, n).map((t, i) => (
        <p key={`${step}-${i}`} className="tutorial-tip tutorial-text" data-testid="tutorial-tip">{t}</p>
      ))}
    </div>
  )
}
