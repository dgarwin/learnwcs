// <PracticeTrack />: the fallback practice music. Plays the synthesised groove
// engine (audio/engine.ts) at a tempo you pick, 80 to 120 BPM.
import { useEffect, useState } from 'react'
import { groove } from '../audio/engine.ts'
import './media.css'

export const MIN_BPM = 80
export const MAX_BPM = 120

const clamp = (n: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(n)))

export function PracticeTrack({ bpm: initial = 92 }: { bpm?: number }) {
  const [bpm, setBpm] = useState(() => clamp(initial))
  const [playing, setPlaying] = useState(false)
  const [beat, setBeat] = useState(-1)

  // Stop the music when the player goes away, and follow the beat while it plays.
  useEffect(() => {
    const off = groove.onBeat((b) => setBeat(b))
    return () => {
      off()
      groove.stop()
    }
  }, [])

  const play = (at = bpm) => {
    groove.start(at)
    setPlaying(true)
  }
  const stop = () => {
    groove.stop()
    setPlaying(false)
    setBeat(-1)
  }
  const change = (v: number) => {
    const next = clamp(v)
    setBpm(next)
    if (playing) play(next) // restart in time at the new tempo
  }

  return (
    <section className="media practice card" data-testid="practice-track" aria-label="Practice track">
      <div className="row practice-head">
        <p className="media-title grow">Practice track</p>
        <span className="practice-bpm" aria-live="polite">{bpm} BPM</span>
      </div>
      <label className="field">
        <span className="label">Tempo</span>
        <input
          className="practice-slider"
          type="range"
          min={MIN_BPM}
          max={MAX_BPM}
          step={1}
          value={bpm}
          onChange={(e) => change(Number(e.target.value))}
          aria-valuetext={`${bpm} beats per minute`}
        />
      </label>
      <div className="row practice-controls">
        {playing ? (
          <button type="button" className="btn btn-block" onClick={stop}>
            Stop
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-block" onClick={() => play()}>
            Play
          </button>
        )}
        <span className={`practice-beat${playing && beat >= 0 && beat % 2 === 1 ? ' is-up' : ''}`} aria-hidden="true" data-beat={beat} />
      </div>
    </section>
  )
}
