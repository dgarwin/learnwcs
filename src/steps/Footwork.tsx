// Walk / triple / quad as tapping rhythms over two beats.
// echo: the app plays a rhythm, you tap it back.
// free: you choose the rhythm and your partner copies you (week 3 leader game).
import { useEffect, useRef, useState } from 'react'
import { groove } from '../audio/engine'
import { shuffle } from '../content/curriculum'
import type { Unit } from '../content/types'
import { buzz, useFrame, useStopGrooveOnUnmount } from '../components/hooks'
import { GameEnd, GameIntro } from '../components/Ribbon'
import type { StepProps } from './basic'

const SWING = 2 / 3
// Step times in beats, measured from the down beat that starts the two-beat unit.
const TIMES: Record<Unit, number[]> = {
  walk: [0, 1],
  triple: [0, SWING, 1],
  quad: [SWING - 1, 0, SWING, 1],
}
const SAY: Record<Unit, string> = { walk: 'walk, walk', triple: 'tri-ple-step', quad: 'and-one-and-two' }
const UNITS: Unit[] = ['walk', 'triple', 'quad']
const COUNT_IN = 4
const LEAD = 0.5 // how far before the down beat a window opens (a quad starts early)
const byCount = (n: number): Unit | null => (n === 2 ? 'walk' : n === 3 ? 'triple' : n === 4 ? 'quad' : null)

function Lane({ unit, from, pos, label, taps }: { unit: Unit | null; from: number; pos: number; label: string; taps?: number[] }) {
  const x = (b: number) => `${((b + LEAD) / 2) * 100}%`
  return (
    <div className="lane-row">
      <span className="lane-label">{label}</span>
      <div className="lane-track">
        <span className="lane-beat" style={{ left: x(0) }} />
        <span className="lane-beat up" style={{ left: x(1) }} />
        {unit && TIMES[unit].map((b) => <i key={b} className={pos >= from + b ? 'lit' : ''} style={{ left: x(b) }} />)}
        {taps?.map((b, i) => <u key={i} style={{ left: x(b - from) }} />)}
        {pos >= from - LEAD && pos < from + 2 - LEAD && <span className="lane-head" style={{ left: x(pos - from) }} />}
      </div>
    </div>
  )
}

export function Footwork({ step, bpm, onDone }: StepProps<'footwork'>) {
  const echo = step.mode === 'echo'
  const [phase, setPhase] = useState<'intro' | 'play' | 'end'>('intro')
  const [calls, setCalls] = useState<Unit[]>([])
  const taps = useRef<number[]>([])
  const [results, setResults] = useState<(Unit | null)[]>([])
  useFrame(phase === 'play')
  useStopGrooveOnUnmount()
  const pos = phase === 'play' ? groove.position() : 0
  // echo: 4-beat cycles (2 call + 2 response). free: back-to-back 2-beat windows.
  const span = echo ? 4 : 2
  const idx = Math.floor((pos - COUNT_IN + LEAD) / span)
  const cycleStart = COUNT_IN + idx * span
  const respStart = cycleStart + (echo ? 2 : 0)
  const total = echo ? 8 : 16

  useEffect(() => {
    if (phase !== 'play' || !echo) return
    return groove.onBeat((beat) => {
      // One beat before each call, schedule its example clicks.
      const c = beat + 1 - COUNT_IN
      if (c >= 0 && c % 4 === 0 && c / 4 < calls.length) for (const b of TIMES[calls[c / 4]]) groove.blip(beat + 1 + b, 1320)
    })
  }, [phase, echo, calls])

  // Score each response window once it has closed.
  useEffect(() => {
    if (phase !== 'play' || idx < 1 || results.length >= idx) return
    const start = COUNT_IN + (idx - 1) * span + (echo ? 2 : 0)
    const n = taps.current.filter((b) => b >= start - LEAD && b < start + 2 - LEAD).length
    const got = byCount(n)
    const next = [...results, got]
    setResults(next)
    const freeDone = !echo && UNITS.every((u) => next.filter((r) => r === u).length >= 2)
    if (next.length >= total || freeDone) {
      groove.stop()
      setPhase('end')
    }
  }, [phase, idx, results, span, echo, total])

  const begin = () => {
    setCalls(shuffle([...UNITS, ...UNITS, ...shuffle(UNITS).slice(0, 2)]))
    taps.current = []
    setResults([])
    groove.start(bpm)
    setPhase('play')
  }
  const tap = () => {
    taps.current.push(groove.position())
    groove.blip(undefined, 990)
    buzz(8)
  }

  if (phase === 'intro')
    return (
      <GameIntro
        title={echo ? 'Echo the feet' : 'Your feet lead'}
        lines={
          echo
            ? ['Each tap is a step. You will hear a rhythm, then tap it back.', 'Walk: 2 steps in 2 beats. Triple: 3 steps. Quad: 4 steps.', 'Listen for two beats, tap for two beats.']
            : ['Each tap is a step. Your partner copies your step speed.', 'Tap walks, triples and quads, in any order you like.', 'Get your partner to do each one twice.']
        }
        onStart={begin}
      />
    )
  const matched = echo ? results.filter((r, i) => r === calls[i]).length : 0
  const tally = (u: Unit) => results.filter((r) => r === u).length
  if (phase === 'end')
    return (
      <GameEnd
        title={echo ? `${matched} of ${results.length} rhythms matched` : 'Your partner followed your feet'}
        lines={echo ? ['Same two beats every time. You changed how many steps fit inside them.'] : [`Walks ${tally('walk')}, triples ${tally('triple')}, quads ${tally('quad')}.`, 'You changed your own step speed and your partner’s changed with it.']}
        onAgain={() => setPhase('intro')}
        onDone={() => onDone(echo ? matched / Math.max(1, results.length) : Math.min(1, UNITS.filter((u) => tally(u) >= 2).length / 3))}
      />
    )
  const counting = idx < 0
  const call = echo && !counting ? calls[idx] : null
  const responding = !counting && pos >= respStart - LEAD
  const last = results[results.length - 1]
  const windowTaps = taps.current.filter((b) => b >= respStart - LEAD)
  return (
    <div className="step game">
      <p className="eyebrow">{counting ? 'Listen first' : echo ? `Rhythm ${Math.min(idx + 1, total)} of ${total}` : 'Tap any rhythm'}</p>
      {echo ? (
        <h2 className="goal">{counting ? 'Get ready' : responding ? 'Your turn' : <em>{call}</em>}</h2>
      ) : (
        <div className="tally">
          {UNITS.map((u) => (
            <span key={u} className={tally(u) >= 2 ? 'done' : ''}>
              {u} {Math.min(2, tally(u))}/2
            </span>
          ))}
        </div>
      )}
      <div className="lanes">
        {echo && <Lane label="Listen" unit={call} from={cycleStart} pos={pos} />}
        <Lane label="You" unit={echo ? call : null} from={respStart} pos={pos} taps={responding ? windowTaps : []} />
      </div>
      <p className="feedback" aria-live="polite">
        {results.length === 0 ? (echo ? 'Listen for two beats, then tap for two.' : 'Two taps is a walk. Try three. Try four.') : echo ? (last === calls[results.length - 1] ? `Matched: ${SAY[last!]}` : `You tapped ${last ?? 'something else'}. That one was a ${calls[results.length - 1]}.`) : last ? `Your partner did a ${last}: ${SAY[last]}` : 'Your partner could not tell what that was.'}
      </p>
      <button className="tap-pad" onPointerDown={tap}>
        Step
      </button>
    </div>
  )
}
