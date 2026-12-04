// Top-down view of the slot with a leader and a follower. Used three ways:
// a looping demo (quizzes), "lead" mode (choose a body move and watch where
// your partner goes) and "read" mode (see the leader's move, predict your path).
import { useEffect, useMemo, useRef, useState } from 'react'
import { groove, judge } from '../audio/engine'
import { PATTERN_NAMES, shuffle } from '../content/curriculum'
import type { PatternId } from '../content/types'
import { buzz, seg, useFrame, useStopGrooveOnUnmount } from '../components/hooks'
import { GameEnd, GameIntro, Ribbon } from '../components/Ribbon'
import type { StepProps } from './basic'

interface Pose {
  lx: number
  ly: number
  h: number // leader heading in degrees, 0 = facing up the screen
  fx: number
  fy: number
  spin: number
  high: boolean
}

/** Where everyone is at beat `t` (0..6) of a pattern. Units: half a slot length. */
export function pose(p: PatternId, t: number): Pose {
  t = Math.max(0, Math.min(6, t))
  const under = p === 'RSU' || p === 'LSU'
  const high = (under || p === 'BLOCK') && t > 0.3 && t < 4.8
  if (p === 'SP' || p === 'BLOCK') {
    return {
      lx: 0,
      ly: 0.1 * seg(t, 0, 1) - 0.1 * seg(t, 2.6, 3.8),
      h: 0,
      fx: 0,
      fy: -1 + 0.6 * seg(t, 0, 2) + 0.07 * seg(t, 2, 2.8) - 0.67 * seg(t, 2.9, 4.8),
      spin: 0,
      high,
    }
  }
  // Passes: the leader leaves the slot on one side, the follower keeps travelling straight through.
  const s = p === 'LSP' || p === 'LSU' ? 1 : -1
  return {
    lx: s * 0.36 * (seg(t, 0, 1.2) - seg(t, 3.4, 4.8)),
    ly: 0,
    h: -s * 180 * seg(t, 2, 4.6),
    fx: 0,
    fy: -1 + 0.62 * seg(t, 0, 2) + 1.0 * seg(t, 2, 4) + 0.38 * seg(t, 4, 5.4),
    spin: under ? s * 360 * seg(t, 1.9, 4.2) : 0,
    high,
  }
}

function Floor({ p, t, ego, you, small }: { p: PatternId; t: number; ego: boolean; you: 'leader' | 'follower' | null; small?: boolean }) {
  const s = pose(p, t)
  // In ego view the camera rides on the leader, who always faces up the screen.
  const a = ego ? (-s.h * Math.PI) / 180 : 0
  const rx = s.fx - (ego ? s.lx : 0)
  const ry = s.fy - (ego ? s.ly : 0)
  const F = { x: rx * Math.cos(a) - ry * Math.sin(a), y: rx * Math.sin(a) + ry * Math.cos(a) }
  const L = ego ? { x: 0, y: 0 } : { x: s.lx, y: s.ly }
  const lead = ego ? 0 : s.h
  const face = (Math.atan2(L.x - F.x, -(L.y - F.y)) * 180) / Math.PI + s.spin
  return (
    <svg className={`floor ${small ? 'small' : ''}`} viewBox={ego ? '-1 -1.32 2 2' : '-1 -1.3 2 2.6'} role="img" aria-label={`Top-down view of ${PATTERN_NAMES[p] ?? 'a pattern'}`}>
      <g transform={ego ? `rotate(${-s.h}) translate(${-s.lx} ${-s.ly})` : undefined}>
        <rect x={-0.3} y={-3} width={0.6} height={6} className="lane" />
        {Array.from({ length: 21 }, (_, i) => (
          <line key={i} x1={-0.3} x2={0.3} y1={-3 + i * 0.3} y2={-3 + i * 0.3} className="lane-tick" />
        ))}
      </g>
      <line x1={L.x} y1={L.y} x2={F.x} y2={F.y} className={`arm ${s.high ? 'high' : ''}`} />
      <g transform={`translate(${F.x} ${F.y}) rotate(${face})`}>
        <path d="M0 -0.22 L0.09 -0.1 L-0.09 -0.1 Z" className="nose follow" />
        <circle r={0.14} className="tok follow" />
      </g>
      <g transform={`translate(${L.x} ${L.y}) rotate(${lead})`}>
        <path d="M0 -0.22 L0.09 -0.1 L-0.09 -0.1 Z" className="nose lead" />
        <circle r={0.14} className="tok lead" />
      </g>
      <text x={L.x} y={L.y + 0.045} className="tok-label">
        {you === 'leader' ? 'you' : 'L'}
      </text>
      <text x={F.x} y={F.y + 0.045} className="tok-label">
        {you === 'follower' ? 'you' : 'F'}
      </text>
      {s.high && (
        <text x={(L.x + F.x) / 2 + 0.08} y={(L.y + F.y) / 2} className="arm-tag">
          arm high
        </text>
      )}
    </svg>
  )
}

const LOOP_RATE = 1.6 // beats per second when there is no music

export function PatternLoop({ pattern }: { pattern: PatternId }) {
  const now = useFrame()
  const t0 = useRef(now)
  const t = ((now - t0.current) * LOOP_RATE) % 7.5
  return <Floor p={pattern} t={t} ego={false} you={null} />
}

const GOAL: Record<string, string> = {
  LSP: 'to your left',
  RSP: 'to your right',
  SP: 'toward you, then back',
  RSU: 'to your right, under your arm',
  LSU: 'to your left, under your arm',
}
const WENT: Record<PatternId, string> = {
  LSP: 'past your left side',
  RSP: 'past your right side',
  SP: 'toward you, then back out',
  RSU: 'past your right side, turning under your arm',
  LSU: 'past your left side, turning under your arm',
  BLOCK: 'toward you and back. Your arm was up, but you were standing in the slot',
}

/** What the follower does when the leader steps `side` (-1 left, 0 stays, 1 right) with the arm low or high. */
function resolve(side: number, high: boolean): PatternId {
  if (side === 0) return high ? 'BLOCK' : 'SP'
  if (side > 0) return high ? 'LSU' : 'LSP'
  return high ? 'RSU' : 'RSP'
}

export function PatternSim({ step, bpm, onDone }: StepProps<'pattern'>) {
  return step.mode === 'lead' ? <Lead step={step} bpm={bpm} onDone={onDone} /> : <Read step={step} bpm={bpm} onDone={onDone} />
}

function Lead({ step, bpm, onDone }: StepProps<'pattern'>) {
  const goals = useMemo(() => shuffle(step.heights ? ['RSU', 'LSU', 'LSP', 'RSU', 'LSU', 'SP'] : ['LSP', 'RSP', 'SP', 'LSP', 'RSP', 'SP']) as PatternId[], [step])
  const [phase, setPhase] = useState<'intro' | 'play' | 'end'>('intro')
  const [gi, setGi] = useState(0)
  const [tries, setTries] = useState(0)
  const [high, setHigh] = useState(false)
  const [run, setRun] = useState<{ p: PatternId; start: number } | null>(null)
  const [base, setBase] = useState(0)
  const [msg, setMsg] = useState<{ text: string; good: boolean } | null>(null)
  const now = useFrame(phase === 'play')
  useStopGrooveOnUnmount()

  const clock = step.music ? groove.position() : now * LOOP_RATE
  const t = run ? clock - run.start : 0

  useEffect(() => {
    if (!run || t < 6) return
    const hit = run.p === goals[gi]
    buzz(hit ? 20 : 60)
    setTries((n) => n + 1)
    setBase(run.start + 6)
    setRun(null)
    if (hit) {
      setMsg({ text: `${PATTERN_NAMES[run.p]}. Your partner went ${WENT[run.p]}.`, good: true })
      if (gi + 1 >= goals.length) {
        groove.stop()
        setPhase('end')
      } else setGi(gi + 1)
    } else setMsg({ text: `Your partner went ${WENT[run.p]}. Try a different move.`, good: false })
  }, [run, t, gi, goals])

  const ask = (side: number) => {
    if (run) return
    if (step.music) {
      const j = judge(groove.position(), groove.spb)
      if (!j.up) {
        setTries((n) => n + 1)
        setMsg({ text: 'That landed on a down beat. Ask on the clap.', good: false })
        return
      }
      setRun({ p: resolve(side, high), start: j.beat + 1 })
    } else setRun({ p: resolve(side, high), start: clock })
    setMsg(null)
  }

  if (phase === 'intro')
    return (
      <GameIntro
        title="Send your partner"
        sound={step.music}
        lines={[
          'You are the leader, facing up the slot. Your partner starts at the far end.',
          step.heights ? 'Choose your arm height, then move your body.' : 'Move your body and see where your partner goes.',
          step.music ? 'Rule 1 is on: your move only counts if you make it on an up beat.' : 'No music yet. Take your time and experiment.',
        ]}
        onStart={() => {
          if (step.music) groove.start(bpm)
          setPhase('play')
        }}
      />
    )
  if (phase === 'end')
    return (
      <GameEnd
        title="Your partner went everywhere you asked"
        lines={[`${goals.length} sends in ${tries} tries.`, 'Your partner kept moving each time. You only changed where the open path was.']}
        onAgain={() => {
          setGi(0)
          setTries(0)
          setMsg(null)
          setPhase('intro')
        }}
        onDone={() => onDone(goals.length / Math.max(tries, goals.length))}
      />
    )
  const count = run ? Math.floor(Math.max(0, t)) + 1 : (((Math.floor(clock + 0.5) - base) % 6) + 6) % 6 + 1
  return (
    <div className="step game">
      <p className="eyebrow">
        Send {gi + 1} of {goals.length}
      </p>
      <h2 className="goal">
        Get your partner to go <em>{GOAL[goals[gi]]}</em>
      </h2>
      {step.music && <Ribbon count={count} />}
      <Floor p={run?.p ?? 'SP'} t={t} ego you="leader" />
      <p className={`feedback ${msg ? (msg.good ? 'good' : 'bad') : ''}`} aria-live="polite">
        {msg?.text ?? (run ? (t < 0 ? 'Asked on the up beat.' : ' ') : step.music ? 'Choose a move on an up beat.' : 'Choose a move.')}
      </p>
      {step.heights && (
        <div className="seg" role="group" aria-label="Arm height">
          <button className={!high ? 'on' : ''} aria-pressed={!high} onClick={() => setHigh(false)}>
            Arm low
          </button>
          <button className={high ? 'on' : ''} aria-pressed={high} onClick={() => setHigh(true)}>
            Arm high
          </button>
        </div>
      )}
      <div className="pads three">
        <button className="pad" disabled={!!run} onPointerDown={() => ask(-1)}>
          ← Step left
        </button>
        <button className="pad" disabled={!!run} onPointerDown={() => ask(0)}>
          Stay in the slot
        </button>
        <button className="pad" disabled={!!run} onPointerDown={() => ask(1)}>
          Step right →
        </button>
      </div>
    </div>
  )
}

const FREEZE = 1.3

function Read({ step, onDone }: StepProps<'pattern'>) {
  const set = (step.heights ? ['LSP', 'RSP', 'RSU', 'LSU', 'SP'] : ['LSP', 'RSP', 'SP']) as PatternId[]
  const rounds = useMemo(() => shuffle([...set, ...set]).slice(0, 6), [step]) // eslint-disable-line
  const [phase, setPhase] = useState<'intro' | 'play' | 'end'>('intro')
  const [ri, setRi] = useState(0)
  const [pick, setPick] = useState<PatternId | null>(null)
  const [right, setRight] = useState(0)
  const [t0, setT0] = useState(0)
  const now = useFrame(phase === 'play')
  const p = rounds[ri]
  const raw = (now - t0) * LOOP_RATE
  // Before the guess the animation stops just after the leader's move; after it, it plays out.
  const t = pick ? Math.min(6, FREEZE + raw) : Math.min(FREEZE, raw)

  if (phase === 'intro')
    return (
      <GameIntro
        title="Read the lead"
        sound={false}
        lines={['You are the follower, already walking down the slot.', 'Watch what the leader does, then say where you will end up.', 'Rule 2: you stay in motion until something acts on you.']}
        onStart={() => {
          setT0(performance.now() / 1000)
          setPhase('play')
        }}
      />
    )
  if (phase === 'end')
    return (
      <GameEnd
        title={right >= 5 ? 'You read your partner well' : 'You are starting to read the lead'}
        lines={[`${right} of ${rounds.length} right first time.`, 'You never had to guess a pattern name on the floor. You kept moving and took the open path.']}
        onAgain={() => {
          setRi(0)
          setRight(0)
          setPick(null)
          setPhase('intro')
        }}
        onDone={() => onDone(right / rounds.length)}
      />
    )
  const choose = (o: PatternId) => {
    if (pick) return
    setPick(o)
    setT0(performance.now() / 1000)
    if (o === p) setRight((n) => n + 1)
    buzz(o === p ? 20 : 60)
  }
  const next = () => {
    if (ri + 1 >= rounds.length) return setPhase('end')
    setRi(ri + 1)
    setPick(null)
    setT0(performance.now() / 1000)
  }
  return (
    <div className="step game">
      <p className="eyebrow">
        Lead {ri + 1} of {rounds.length}
      </p>
      <h2 className="goal">Where are you headed?</h2>
      <Floor p={p} t={t} ego={false} you="follower" small={step.heights} />
      <div className="options compact">
        {set.map((o) => (
          <button key={o} className={`option ${pick ? (o === p ? 'right' : o === pick ? 'wrong' : '') : ''}`} disabled={!!pick || t < FREEZE} onClick={() => choose(o)}>
            {WENT[o].replace(/your/g, 'their').replace('toward you', 'toward them')}
          </button>
        ))}
      </div>
      <div className="step-foot" aria-live="polite">
        {pick && (
          <>
            <p className={`feedback ${pick === p ? 'good' : 'bad'}`}>
              {pick === p ? 'Yes.' : 'Not quite.'} {PATTERN_NAMES[p]}: you travel {WENT[p].replace(/your/g, 'their').replace('toward you', 'toward them')}.
            </p>
            <button className="btn primary" onClick={next}>
              {ri + 1 >= rounds.length ? 'Done' : 'Next'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
