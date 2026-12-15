import { useEffect, useRef, useState } from 'react'
import { groove } from '../../audio/engine.ts'
import { badgeClock, follow, type BeatInfo } from './beat.ts'

const GROUPS = ['1 2', '3&4', '5&6'] as const

/**
 * The BOOM/TICK badge and the 6-count over the stage (S16). It follows the
 * groove engine's audio clock while the practice track plays, and the page's
 * clock at `bpm` otherwise, so the beat never stops when sound is blocked.
 */
export function BeatBadge({ bpm, paused = false }: { bpm: number; paused?: boolean }) {
  const [current, setBeat] = useState<BeatInfo | null>(null)
  const bpmRef = useRef(bpm)
  useEffect(() => {
    bpmRef.current = bpm
  }, [bpm])

  useEffect(() => {
    if (paused) return
    return follow(badgeClock(groove, () => (groove.playing ? groove.bpm : bpmRef.current)), setBeat)
  }, [paused])

  const beat = paused ? null : current
  const kind = beat?.kind
  return (
    <>
      <div className="beat-counts" aria-hidden="true" data-testid="beat-counts">
        {GROUPS.map((g, i) => (
          <span key={g} className={beat?.group === i ? 'is-on' : undefined}>{g}</span>
        ))}
      </div>
      <div className="beat-badge" aria-hidden="true" data-testid="beat-badge" data-beat={beat?.beat ?? -1} data-kind={kind ?? ''}>
        <span className={kind === 'boom' ? 'is-on' : undefined}>BOOM</span>
        <span className={kind === 'tick' ? 'is-on' : undefined}>TICK</span>
      </div>
    </>
  )
}
