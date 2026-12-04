// Week 1 leader game. You and your partner travel the slot together. Requests
// only land on down beats, and once moving you both keep moving until you ask
// for something else, so stopping on the star takes planning.
import { useEffect, useRef, useState } from 'react'
import { groove, judge } from '../audio/engine'
import { buzz, useStopGrooveOnUnmount } from '../components/hooks'
import { GameEnd, GameIntro } from '../components/Ribbon'
import type { StepProps } from './basic'

const CELLS = 8 // positions 0..8, in half steps; stars sit on even positions
const STARS = 4

const nextStar = (from: number) => {
  const spots = [0, 2, 4, 6, 8].filter((s) => Math.abs(s - from) >= 2)
  return spots[Math.floor(Math.random() * spots.length)]
}

export function Park({ bpm, onDone }: StepProps<'park'>) {
  const [phase, setPhase] = useState<'intro' | 'play' | 'end'>('intro')
  const [view, setView] = useState({ p: 4, v: 0, star: 0, got: 0, up: false })
  const [msg, setMsg] = useState({ text: '', good: true })
  const sim = useRef({ p: 4, v: 0, star: 0, got: 0, pending: null as number | null, slips: 0 })
  useStopGrooveOnUnmount()

  useEffect(() => {
    if (phase !== 'play') return
    return groove.onBeat((beat) => {
      const s = sim.current
      // A request made on a down beat takes effect on the up beat that follows it.
      if (s.pending !== null && beat % 2 === 1) {
        s.v = s.pending
        s.pending = null
      }
      const to = s.p + s.v
      if (to < 0 || to > CELLS) {
        s.v = 0
        s.slips++
        buzz(60)
        setMsg({ text: 'You ran out of slot. Your partner keeps going until you ask them to settle.', good: false })
      } else s.p = to
      if (s.v === 0 && s.p === s.star) {
        s.got++
        buzz(25)
        setMsg({ text: 'Settled on the star.', good: true })
        if (s.got >= STARS) {
          groove.stop()
          setPhase('end')
        } else s.star = nextStar(s.p)
      }
      setView({ p: s.p, v: s.v, star: s.star, got: s.got, up: beat % 2 === 1 })
    })
  }, [phase])

  const begin = () => {
    sim.current = { p: 4, v: 0, star: nextStar(4), got: 0, pending: null, slips: 0 }
    setView({ p: 4, v: 0, star: sim.current.star, got: 0, up: false })
    setMsg({ text: '', good: true })
    groove.start(bpm)
    setPhase('play')
  }
  const ask = (v: number) => {
    const j = judge(groove.position(), groove.spb)
    if (j.up) {
      sim.current.slips++
      setMsg({ text: 'That landed on an up beat. Your partner did not feel it. Ask on the thump.', good: false })
      return
    }
    sim.current.pending = v
    setMsg({ text: v === 0 ? 'Asked to settle.' : 'Asked on the down beat.', good: true })
  }

  if (phase === 'intro')
    return (
      <GameIntro
        title="Park on the star"
        lines={['You and your partner travel the slot together.', 'Ask to go up, go down, or settle. Requests only work on a down beat (the thump).', 'Once you are moving, you both keep moving until you ask for something else.', `Settle on ${STARS} stars.`]}
        onStart={begin}
      />
    )
  if (phase === 'end') {
    const slips = sim.current.slips
    return <GameEnd title="Four stars, both rules" lines={[slips ? `${slips} slip${slips > 1 ? 's' : ''} along the way.` : 'Not a single slip.', 'Notice you had to ask before you wanted the change to happen.']} onAgain={() => setPhase('intro')} onDone={() => onDone(STARS / (STARS + slips))} />
  }
  const y = (p: number) => 8 + (p / CELLS) * 84
  return (
    <div className="step game">
      <p className="eyebrow">
        Star {Math.min(view.got + 1, STARS)} of {STARS} · {view.v === 0 ? 'settled' : 'in motion'}
      </p>
      <div className="park">
        <div className={`beat-light ${view.up ? 'up' : ''}`}>{view.up ? 'up' : 'down'}</div>
        <div className="park-slot">
          <span className="park-star" style={{ top: `${y(view.star)}%` }}>
            ★
          </span>
          <span className="park-pair" style={{ top: `${y(view.p)}%`, transitionDuration: `${groove.spb}s` }}>
            <i className="tok-f">F</i>
            <i className="tok-l">you</i>
          </span>
        </div>
      </div>
      <p className={`feedback ${msg.text ? (msg.good ? 'good' : 'bad') : ''}`} aria-live="polite">
        {msg.text || 'Ask on the thump.'}
      </p>
      <div className="pads three">
        <button className="pad" onPointerDown={() => ask(-1)}>
          ↑ Go up
        </button>
        <button className="pad" onPointerDown={() => ask(0)}>
          Settle
        </button>
        <button className="pad" onPointerDown={() => ask(1)}>
          ↓ Go down
        </button>
      </div>
    </div>
  )
}
