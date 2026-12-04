import { useState } from 'react'
import { groove } from '../audio/engine'
import type { Step } from '../content/types'
import { InfoStep, MoveStep, QuizStep, SocialStep, WordStep } from '../steps/basic'

interface Props {
  title: string
  steps: Step[]
  bpm: number
  onExit: () => void
  onFinish: (score: number) => void
  onWords?: (words: string[]) => void
}

/** Plays a list of steps one after another and reports the average score. */
export function Runner({ title, steps, bpm, onExit, onFinish, onWords }: Props) {
  const [i, setI] = useState(0)
  const [scores, setScores] = useState<number[]>([])
  const step = steps[i]
  const done = (score: number) => {
    const next = [...scores, score]
    if (i + 1 >= steps.length) return onFinish(next.reduce((a, b) => a + b, 0) / next.length)
    setScores(next)
    setI(i + 1)
  }
  const back = () => {
    setScores(scores.slice(0, -1))
    setI(i - 1)
  }
  const common = { bpm, onDone: done, onWords }
  return (
    <div className="runner">
      <header className="runner-top">
        <button className="icon-btn" onClick={onExit} aria-label="Close this stage">
          ✕
        </button>
        {i > 0 && (
          <button className="icon-btn" onClick={back} aria-label="Go back one step">
            ←
          </button>
        )}
        <div className="runner-meta">
          <span>{title}</span>
          <div className="segments" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={i}>
            {steps.map((_, n) => (
              <i key={n} className={n < i ? 'done' : n === i ? 'now' : ''} />
            ))}
          </div>
        </div>
        <MuteButton />
      </header>
      <main className="runner-body" key={i}>
        {step.kind === 'info' && <InfoStep step={step} {...common} />}
        {step.kind === 'word' && <WordStep step={step} {...common} />}
        {step.kind === 'move' && <MoveStep step={step} {...common} />}
        {step.kind === 'social' && <SocialStep step={step} {...common} />}
        {step.kind === 'quiz' && <QuizStep step={step} {...common} />}
      </main>
    </div>
  )
}

export const starsFor = (score: number) => (score >= 0.85 ? 3 : score >= 0.6 ? 2 : 1)

export function Stars({ score }: { score: number }) {
  const n = starsFor(score)
  return (
    <span className="stars" aria-label={`${n} of 3 stars`}>
      {[1, 2, 3].map((k) => (
        <i key={k} className={k <= n ? 'on' : ''}>
          ★
        </i>
      ))}
    </span>
  )
}

/** Mutes every sound in the app. The setting lasts until the page is refreshed. */
export function MuteButton() {
  const [muted, setMuted] = useState(groove.muted)
  return (
    <button
      className={`icon-btn ${muted ? 'on' : ''}`}
      aria-pressed={muted}
      aria-label={muted ? 'Turn sound on' : 'Mute sound'}
      title={muted ? 'Turn sound on' : 'Mute sound'}
      onClick={() => {
        groove.setMuted(!muted)
        setMuted(!muted)
      }}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {muted ? (
          <path d="M17 9l5 6M22 9l-5 6" />
        ) : (
          <>
            <path d="M16.5 8.5a5 5 0 0 1 0 7" />
            <path d="M19 6a8.5 8.5 0 0 1 0 12" />
          </>
        )}
      </svg>
    </button>
  )
}
