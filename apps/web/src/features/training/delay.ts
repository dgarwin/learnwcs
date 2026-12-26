// Delayed replay: the camera's picture from N seconds ago, like the coaching
// mirror apps. Frames are kept as small JPEGs (about 12 a second) only as
// long as the delay needs, then dropped; nothing is saved or uploaded.

export const DELAY_MIN_SEC = 10
export const DELAY_MAX_SEC = 180
export const DELAY_STEP_SEC = 10
export const REPLAY_FPS = 12

/** A delay in whole 10 s steps, from 10 s to 3 min. */
export function clampDelay(sec: number): number {
  const s = Math.round(sec / DELAY_STEP_SEC) * DELAY_STEP_SEC
  return Math.min(DELAY_MAX_SEC, Math.max(DELAY_MIN_SEC, Number.isFinite(s) ? s : 30))
}

/** "30s", "1:20", "3:00" */
export function delayLabel(sec: number): string {
  return sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

export interface Frame<T> {
  t: number
  frame: T
}

/** Frames in the order taken; `at` hands back the one to show and lets go of older ones. */
export class DelayBuffer<T> {
  private frames: Frame<T>[] = []
  push(t: number, frame: T) {
    this.frames.push({ t, frame })
  }
  /** The newest frame taken at least `delayMs` before `now`, or null while the delay is still filling. */
  at(now: number, delayMs: number): T | null {
    const cut = now - delayMs
    let i = -1
    for (let k = 0; k < this.frames.length && this.frames[k].t <= cut; k++) i = k
    if (i < 0) return null
    // Older frames will never be shown again.
    if (i > 0) this.frames.splice(0, i)
    return this.frames[0].frame
  }
  get size() {
    return this.frames.length
  }
  clear() {
    this.frames = []
  }
}
