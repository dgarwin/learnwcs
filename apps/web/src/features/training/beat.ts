// The BOOM/TICK beat badge's clock (S16). The badge reads the beat position
// every animation frame, never from timers, so it can't drift: while the
// groove engine plays, the position comes from the audio clock
// (audio/engine.ts `position()`, which itself falls back to the page clock when
// the browser blocks audio); while it doesn't play, the badge keeps the beat on
// the page clock at the drill's tempo. Either way the dancer can train by
// watching the beat when they can't hear it.
//
// Beat numbering follows the engine: beat 0 is a down beat (count 1, BOOM);
// odd beats are up beats (counts 2, 4, 6, TICK).

export type BeatKind = 'boom' | 'tick'

export interface BeatInfo {
  /** Whole beats since the start. */
  beat: number
  kind: BeatKind
  /** Which part of the 6-count the beat is in: 0 is "1 2", 1 is "3&4", 2 is "5&6". */
  group: 0 | 1 | 2
}

/** Anything that can say where in the beat we are, in beats. Negative during a lead-in. */
export interface BeatClock {
  position(): number
}

/** The groove engine's surface the badge needs (audio/engine.ts `groove`). */
export interface GrooveLike {
  playing: boolean
  bpm: number
  position(): number
}

export function beatInfo(position: number): BeatInfo | null {
  if (!Number.isFinite(position) || position < 0) return null
  const beat = Math.floor(position)
  return { beat, kind: beat % 2 === 0 ? 'boom' : 'tick', group: (Math.floor(beat / 2) % 3) as 0 | 1 | 2 }
}

/**
 * The badge's clock: the engine's position while it plays, else the page
 * clock from when the badge started, at `bpm()`.
 */
export function badgeClock(groove: GrooveLike, bpm: () => number, pageMs: () => number = () => performance.now()): BeatClock {
  let t0 = pageMs()
  let wasPlaying = groove.playing
  return {
    position() {
      if (groove.playing) {
        wasPlaying = true
        return groove.position()
      }
      // The music just stopped: carry on silently from here, starting on a down beat.
      if (wasPlaying) {
        wasPlaying = false
        t0 = pageMs()
      }
      return (pageMs() - t0) / 1000 / (60 / bpm())
    },
  }
}

/** Reads a clock once per frame and reports each new beat once. */
export class BeatFollower {
  private last: number | null = null
  private readonly clock: BeatClock
  private readonly onBeat: (b: BeatInfo | null) => void

  constructor(clock: BeatClock, onBeat: (b: BeatInfo | null) => void) {
    this.clock = clock
    this.onBeat = onBeat
  }

  /** Call on every animation frame. */
  frame(): BeatInfo | null {
    const b = beatInfo(this.clock.position())
    const key = b ? b.beat : null
    if (key !== this.last) {
      this.last = key
      this.onBeat(b)
    }
    return b
  }
}

/** Runs a follower on requestAnimationFrame until the returned function is called. */
export function follow(clock: BeatClock, onBeat: (b: BeatInfo | null) => void, raf = requestAnimationFrame, caf = cancelAnimationFrame): () => void {
  const f = new BeatFollower(clock, onBeat)
  let id = 0
  const loop = () => {
    f.frame()
    id = raf(loop)
  }
  loop()
  return () => caf(id)
}
