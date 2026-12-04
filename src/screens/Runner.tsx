import { useState } from 'react'
import type { Step } from '../content/types'
import { BeatTap } from '../steps/BeatTap'
import { Footwork } from '../steps/Footwork'
import { Park } from '../steps/Park'
import { PatternSim } from '../steps/PatternSim'
import { InfoStep, MoveStep, QuizStep, WordStep } from '../steps/basic'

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
  const common = { bpm, onDone: done, onWords }
  return (
    <div className="runner">
      <header className="runner-top">
        <button className="icon-btn" onClick={onExit} aria-label="Close and go back">
          ✕
        </button>
        <div className="runner-meta">
          <span>{title}</span>
          <div className="segments" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={i}>
            {steps.map((_, n) => (
              <i key={n} className={n < i ? 'done' : n === i ? 'now' : ''} />
            ))}
          </div>
        </div>
      </header>
      <main className="runner-body" key={i}>
        {step.kind === 'info' && <InfoStep step={step} {...common} />}
        {step.kind === 'word' && <WordStep step={step} {...common} />}
        {step.kind === 'move' && <MoveStep step={step} {...common} />}
        {step.kind === 'quiz' && <QuizStep step={step} {...common} />}
        {step.kind === 'beattap' && <BeatTap step={step} {...common} />}
        {step.kind === 'park' && <Park step={step} {...common} />}
        {step.kind === 'pattern' && <PatternSim step={step} {...common} />}
        {step.kind === 'footwork' && <Footwork step={step} {...common} />}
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
