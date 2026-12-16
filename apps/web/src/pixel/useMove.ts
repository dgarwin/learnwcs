import type { DanceMove } from '@8bit/shared'
import { useEffect, useState } from 'react'
import { MOVES, moveFrame, type MoveFrame } from './moves.ts'

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The current frame of a dance move, stepping on a timer (held still with reduced motion). */
export function useMoveFrame(move: DanceMove | undefined): MoveFrame {
  // The tick counts per move, so a new move starts on its first frame.
  const [tick, setTick] = useState<{ move?: DanceMove; i: number }>({ move, i: 0 })
  useEffect(() => {
    if (!move || reduced()) return
    const t = setInterval(() => setTick((p) => ({ move, i: p.move === move ? p.i + 1 : 1 })), MOVES[move].ms)
    return () => clearInterval(t)
  }, [move])
  return moveFrame(move, tick.move === move ? tick.i : 0)
}
