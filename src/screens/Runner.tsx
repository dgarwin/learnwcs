import { useState } from 'react'
import { groove } from '../audio/engine'
import { useProgress, useStore } from '../state/store'
import type { Step } from '../content/types'
import { InfoStep, MoveStep, QuizStep, WordStep } from '../steps/basic'
import { DanceGame } from '../steps/DanceGame'

interface Props {
  title: string
  steps: Step[]
  bpm: number
  onExit: () => void
  /** Leave for the previous activity. Shown as the back button on the first step. */
  onBack?: () => void
  /** Step to open on; -1 means the last step, as when coming back from the next activity. */
  startAt?: number
  /** Told whenever the current step changes, so it can be saved. */
  onStep?: (step: number) => void
  onFinish: (score: number) => void
  onWords?: (words: string[]) => void
}

/** Plays a list of steps one after another and reports the average score. */
export function Runner({ title, steps, bpm, onExit, onBack, startAt = 0, onStep, onFinish, onWords }: Props) {
  const first = startAt < 0 ? steps.length - 1 : Math.min(startAt, steps.length - 1)
  const [i, setStep] = useState(first)
  // Steps skipped over by opening part-way through count as done.
  const [scores, setScores] = useState<number[]>(() => Array.from({ length: first }, () => 1))
  const setI = (n: number) => {
    setStep(n)
    onStep?.(n)
  }
  const step = steps[i]
  const done = (score: number) => {
    const next = [...scores, score]
    if (i + 1 >= steps.length) return onFinish(next.reduce((a, b) => a + b, 0) / next.length)
    setScores(next)
    setI(i + 1)
  }
  const back = () => {
    if (i === 0) return onBack?.()
    setScores(scores.slice(0, -1))
    setI(i - 1)
  }
  const common = { bpm, onDone: done, onWords }
  return (
    <div className="runner">
      <header className="runner-top">
        <button className="icon-btn" onClick={onExit} aria-label="Home: back to the path" title="Home">
          <HomeIcon />
        </button>
        {(i > 0 || onBack) && (
          <button className="icon-btn" onClick={back} aria-label={i > 0 ? 'Go back one step' : 'Go back to the last activity'}>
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
        {step.kind === 'social' && <DanceGame step={step} {...common} />}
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

export function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11l9-7 9 7" />
      <path d="M5.5 9.5V20h5v-5.5h3V20h5V9.5" />
    </svg>
  )
}

/** Mutes every sound in the app. Saved with the rest of your progress. */
export function MuteButton() {
  const store = useStore()
  const { muted } = useProgress()
  const setMuted = (m: boolean) => store.setMuted(m)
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
