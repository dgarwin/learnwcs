// Round 1: tap the down beats (where leaders ask). Round 2: tap the up beats.
import { useEffect, useRef, useState } from 'react'
import { groove, judge } from '../audio/engine'
import { buzz, useFrame, useStopGrooveOnUnmount } from '../components/hooks'
import { GameEnd, GameIntro } from '../components/Ribbon'
import type { StepProps } from './basic'

const COUNT_IN = 4
const TARGETS = 8
const GOOD_MS = 150

export function BeatTap({ bpm, onDone }: StepProps<'beattap'>) {
  const [phase, setPhase] = useState<'intro' | 'play' | 'between' | 'end'>('intro')
  const [round, setRound] = useState(1)
  const [msg, setMsg] = useState('')
  const hits = useRef(new Map<number, number>())
  const downs = useRef(0)
  const [best, setBest] = useState(0)
  const [summary, setSummary] = useState({ hits: 0, mean: 0, downs: 0 })
  useFrame(phase === 'play')
  useStopGrooveOnUnmount()
  const pos = phase === 'play' ? groove.position() : 0
  const lastBeat = COUNT_IN + TARGETS * 2
  const wantUp = round === 2

  useEffect(() => {
    if (phase !== 'play' || pos < lastBeat + 0.6) return
    groove.stop()
    const offs = [...hits.current.values()]
    const s = { hits: offs.length, mean: offs.length ? offs.reduce((a, b) => a + b, 0) / offs.length : 0, downs: downs.current }
    setSummary(s)
    setBest((b) => Math.max(b, s.hits / TARGETS))
    setPhase(round === 1 ? 'between' : 'end')
  }, [phase, pos, lastBeat, round])

  const begin = (r: number) => {
    hits.current = new Map()
    downs.current = 0
    setRound(r)
    setMsg('')
    groove.start(bpm)
    setPhase('play')
  }

  const tap = () => {
    const j = judge(groove.position(), groove.spb)
    if (j.beat < COUNT_IN || j.beat >= lastBeat) return
    if (j.up !== wantUp) {
      downs.current++
      setMsg(wantUp ? 'That was the thump. Wait for the clap.' : 'That was the clap. Wait for the thump.')
      return
    }
    if (Math.abs(j.offMs) <= GOOD_MS) {
      if (!hits.current.has(j.beat)) hits.current.set(j.beat, j.offMs)
      buzz()
      setMsg(Math.abs(j.offMs) < 60 ? 'Right on it' : j.offMs < 0 ? 'A touch early' : 'A touch late')
    } else setMsg(j.offMs < 0 ? 'Early' : 'Late')
  }

  if (phase === 'intro')
    return (
      <GameIntro
        title="Thump and clap"
        lines={['The low thump is the down beat. The clap is the up beat.', 'Round 1: tap on every thump. That is where leaders ask.', 'Round 2: tap on every clap.', 'The ball lands on the down beat and peaks on the up beat.', 'Even better: bounce your whole body along while you tap.']}
        onStart={() => begin(1)}
      />
    )
  const tendency = Math.abs(summary.mean) < 35 ? 'Your timing sat right on the beat.' : `You tend to tap about ${Math.round(Math.abs(summary.mean) / 10) * 10} ms ${summary.mean < 0 ? 'early' : 'late'}.`
  const lines = [`${summary.hits} of ${TARGETS} ${wantUp ? 'claps' : 'thumps'} caught.`, ...(summary.hits ? [tendency] : []), ...(summary.downs ? [`${summary.downs} tap${summary.downs > 1 ? 's' : ''} landed on the other beat.`] : [])]
  if (phase === 'between')
    return (
      <div className="step">
        <p className="eyebrow">Round 1 done</p>
        <h2>{summary.hits >= 6 ? 'You found the down beat' : 'The down beat is in there'}</h2>
        {lines.map((l) => (
          <p key={l} className="lede">
            {l}
          </p>
        ))}
        <div className="step-foot stack">
          <button className="btn primary" onClick={() => begin(2)}>
            Round 2: the up beat
          </button>
          <button className="btn" onClick={() => begin(1)}>
            Repeat round 1
          </button>
        </div>
      </div>
    )
  if (phase === 'end') return <GameEnd title={summary.hits >= 6 ? 'You can tell thump from clap' : 'Keep listening for the two sounds'} lines={lines} onAgain={() => setPhase('intro')} onDone={() => onDone(best)} />

  const counting = pos < COUNT_IN - 0.5
  const lift = (1 - Math.cos(Math.PI * pos)) / 2 // 0 on down beats, 1 on up beats
  const done = Math.min(TARGETS, Math.max(0, Math.floor((pos - COUNT_IN + 0.5) / 2)))
  return (
    <div className="step game">
      <p className="eyebrow">
        Round {round} · {counting ? 'listen first' : `${done} of ${TARGETS}`}
      </p>
      <div className="bounce" aria-hidden="true">
        <span className="bounce-up">up</span>
        <i style={{ transform: `translateY(${(1 - lift) * 110}px)` }} className={(wantUp ? lift > 0.85 : lift < 0.15) ? 'peak' : ''} />
        <span className="bounce-down">down</span>
      </div>
      <p className="feedback" aria-live="polite">
        {counting ? 'Listen: thump, clap, thump, clap…' : msg || (wantUp ? 'Tap on the clap.' : 'Tap on the thump.')}
      </p>
      <button className="tap-pad" onPointerDown={tap}>
        Tap
      </button>
    </div>
  )
}
