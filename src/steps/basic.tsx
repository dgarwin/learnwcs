import { useEffect, useMemo, useRef, useState } from 'react'
import { groove } from '../audio/engine'
import { shuffle } from '../content/curriculum'
import type { Question, Step, Term } from '../content/types'
import { useFrame, useStopGrooveOnUnmount, useWakeLock } from '../components/hooks'
import { PatternLoop } from './PatternSim'

export interface StepProps<K extends Step['kind']> {
  step: Extract<Step, { kind: K }>
  bpm: number
  onDone: (score: number) => void
  onWords?: (words: string[]) => void
}

/** Lets the learner hear a down beat, an up beat, and the two in time. */
export function BeatDemo() {
  const [now, setNow] = useState<'boom' | 'tick' | null>(null)
  const [playing, setPlaying] = useState(false)
  const myRun = useRef(0)
  // Only stop the music on unmount if this demo started it. The Solo Dancing
  // step unmounts the demo at the moment it starts its own music.
  useEffect(() => {
    if (!playing) return
    const off = groove.onBeat((beat) => {
      if (beat >= 8) {
        groove.stop()
        setPlaying(false)
        setNow(null)
      } else setNow(beat % 2 === 0 ? 'boom' : 'tick')
    })
    return () => {
      off()
      if (groove.run === myRun.current) groove.stop()
    }
  }, [playing])
  const one = (kind: 'boom' | 'tick') => {
    groove.stop()
    setPlaying(false)
    groove.hit(kind)
    setNow(kind)
    window.setTimeout(() => setNow((n) => (n === kind ? null : n)), 350)
  }
  return (
    <div className="beat-demo">
      <h3>Hear the two beats</h3>
      <div className="beat-pair">
        <button className={`beat-btn down ${now === 'boom' ? 'now' : ''}`} onClick={() => one('boom')}>
          <b>Boom</b>
          <span>down beat</span>
        </button>
        <button className={`beat-btn up ${now === 'tick' ? 'now' : ''}`} onClick={() => one('tick')}>
          <b>Tick</b>
          <span>up beat</span>
        </button>
      </div>
      <button
        className="btn"
        onClick={() => {
          if (playing) {
            groove.stop()
            setPlaying(false)
            setNow(null)
          } else {
            groove.start(84, true)
            myRun.current = groove.run
            setPlaying(true)
          }
        }}
      >
        {playing ? 'Stop' : 'Play them in time'}
      </button>
      <p className="muted small">No sound? Turn your volume up. On iPhone, switch off silent mode.</p>
    </div>
  )
}

/** Defines the words that first come up on this step. */
export function NewWords({ terms }: { terms?: Term[] }) {
  if (!terms?.length) return null
  const patterns = terms.every((t) => t.pattern)
  return (
    <div className="new-words">
      <p className="eyebrow">{patterns ? (terms.length > 1 ? 'New patterns' : 'New pattern') : terms.length > 1 ? 'New words' : 'New word'}</p>
      <dl className="terms">
        {terms.map((t) => (
          <div key={t.term}>
            <dt>{t.term}</dt>
            <dd>{t.def}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function InfoStep({ step, onDone }: StepProps<'info'>) {
  return (
    <div className="step">
      <h2>{step.title}</h2>
      {step.body.map((p) => (
        <p key={p} className="lede">
          {p}
        </p>
      ))}
      {step.beats && <BeatDemo />}
      <NewWords terms={step.terms} />
      <div className="step-foot">
        <button className="btn primary" onClick={() => onDone(1)}>
          Start
        </button>
      </div>
    </div>
  )
}

export function WordStep({ step, onDone, onWords }: StepProps<'word'>) {
  const [picked, setPicked] = useState<string[]>([])
  const [own, setOwn] = useState('')
  const words = [...picked, ...(own.trim() ? [own.trim().toLowerCase()] : [])]
  const toggle = (w: string) => setPicked((p) => (p.includes(w) ? p.filter((x) => x !== w) : [...p, w]))
  return (
    <div className="step">
      <p className="eyebrow">{step.title}</p>
      <h2>{step.prompt}</h2>
      <p className="muted">{step.hint}</p>
      <NewWords terms={step.terms} />
      <div className="chips">
        {step.chips.map((w) => (
          <button key={w} className={`chip ${picked.includes(w) ? 'on' : ''}`} aria-pressed={picked.includes(w)} onClick={() => toggle(w)}>
            {w}
          </button>
        ))}
      </div>
      <label className="own" htmlFor="own-word">
        Or your own word
        <input id="own-word" value={own} onChange={(e) => setOwn(e.target.value)} maxLength={24} autoComplete="off" placeholder="type a word" />
      </label>
      <div className="step-foot">
        <p className="muted small">{words.length ? `Your words: ${words.join(', ')}` : 'Pick at least one word.'}</p>
        <button
          className="btn primary"
          disabled={!words.length}
          onClick={() => {
            onWords?.(words)
            onDone(1)
          }}
        >
          Keep {words.length > 1 ? 'these words' : 'this word'}
        </button>
      </div>
    </div>
  )
}

export function MoveStep({ step, bpm, onDone }: StepProps<'move'>) {
  const [phase, setPhase] = useState<'ready' | 'go' | 'check'>('ready')
  const [startedAt, setStartedAt] = useState(0)
  const now = useFrame(phase === 'go')
  const left = Math.max(0, step.seconds - (now - startedAt))
  useStopGrooveOnUnmount()
  useWakeLock(phase === 'go')
  useEffect(() => {
    if (phase === 'go' && left <= 0) {
      groove.stop()
      groove.unlock()
      groove.blip(undefined, 660)
      setPhase('check')
    }
  }, [phase, left])

  const start = () => {
    setStartedAt(performance.now() / 1000)
    if (step.music) groove.start(bpm)
    setPhase('go')
  }
  const finish = () => {
    groove.stop()
    setPhase('check')
  }
  const R = 96
  const C = 2 * Math.PI * R
  return (
    <div className="step">
      <p className="eyebrow">{step.title} · phone down</p>
      {phase !== 'check' && <h2>{step.instruction}</h2>}
      {phase === 'ready' && (
        <>
          <p className="criteria">
            <b>You’ve got it when:</b> {step.success}
          </p>
          <NewWords terms={step.terms} />
          {step.solo && <p className="muted">{step.solo}</p>}
          {step.beats && <BeatDemo />}
          <div className="step-foot">
            <p className="muted small">
              {step.seconds} seconds{step.music ? ', with music' : ', no music'}. Prop your phone where you can hear it.
            </p>
            <button className="btn primary big" onClick={start}>
              Start moving
            </button>
          </div>
        </>
      )}
      {phase === 'go' && (
        <>
          <div className="timer" role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
            <svg viewBox="-110 -110 220 220">
              <circle r={R} className="timer-track" />
              <circle r={R} className="timer-arc" strokeDasharray={C} strokeDashoffset={C * (1 - left / step.seconds)} transform="rotate(-90)" />
            </svg>
            <span>{Math.ceil(left)}</span>
          </div>
          <div className="step-foot">
            <button className="btn big" onClick={finish}>
              I’m done
            </button>
          </div>
        </>
      )}
      {phase === 'check' && (
        <>
          <h2>{step.check}</h2>
          <p className="criteria">
            <b>You’ve got it when:</b> {step.success}
          </p>
          <div className="step-foot stack">
            <button className="btn primary" onClick={() => onDone(1)}>
              Yes
            </button>
            <button className="btn" onClick={() => onDone(0.6)}>
              Partly
            </button>
            <button className="btn" onClick={() => setPhase('ready')}>
              Not yet. Go again
            </button>
            <button className="btn ghost" onClick={() => onDone(0.3)}>
              Skip for now
            </button>
          </div>
        </>
      )}
    </div>
  )
}

interface Shown extends Question {
  order: number[]
}

export function QuizStep({ step, onDone }: StepProps<'quiz'>) {
  // Shuffle answer order once, except yes/no style pairs which read better in a fixed order.
  const qs: Shown[] = useMemo(
    () => step.questions.map((q) => ({ ...q, order: q.options.length > 2 ? shuffle(q.options.map((_, i) => i)) : q.options.map((_, i) => i) })),
    [step],
  )
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const [firstTry, setFirstTry] = useState(0)
  const [tries, setTries] = useState(0)
  const q = qs[i]
  const right = chosen === q.answer
  const pick = (o: number) => {
    if (right) return
    setChosen(o)
    if (o === q.answer && tries === 0) setFirstTry((n) => n + 1)
    setTries((n) => n + 1)
  }
  const next = () => {
    if (i + 1 >= qs.length) return onDone(firstTry / qs.length)
    setI(i + 1)
    setChosen(null)
    setTries(0)
  }
  return (
    <div className="step">
      <p className="eyebrow">
        {step.title} · {i + 1} of {qs.length}
      </p>
      {step.intro && i === 0 && chosen === null && <p className="muted">{step.intro}</p>}
      {q.pattern && <PatternLoop pattern={q.pattern} key={`${i}-${q.pattern}`} />}
      <h2>{q.prompt}</h2>
      <div className="options">
        {q.order.map((o) => (
          <button key={o} className={`option ${chosen === o ? (o === q.answer ? 'right' : 'wrong') : ''}`} onClick={() => pick(o)}>
            {q.options[o]}
          </button>
        ))}
      </div>
      <div className="step-foot" aria-live="polite">
        {chosen !== null && <p className={`feedback ${right ? 'good' : 'bad'}`}>{right ? q.why : 'Not that one. Try another.'}</p>}
        {right && (
          <button className="btn primary" onClick={next}>
            {i + 1 >= qs.length ? 'Done' : 'Next'}
          </button>
        )}
      </div>
    </div>
  )
}
