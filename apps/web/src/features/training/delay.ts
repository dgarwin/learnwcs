// Delay: the camera's picture from a while ago, like the coaching mirror
// apps, so you can dance and then watch yourself. Frames are kept as small
// JPEGs only as long as the delay needs, then dropped; nothing is saved or
// uploaded. One button steps through the delays.

export const DELAYS = [0, 30, 60, 120, 300] as const
export type Delay = (typeof DELAYS)[number]

export const isDelay = (n: number): n is Delay => (DELAYS as readonly number[]).includes(n)

/** 0s, 30s, 1m, 2m, 5m, then back to 0s. */
export const nextDelay = (d: Delay): Delay => DELAYS[(DELAYS.indexOf(d) + 1) % DELAYS.length]

/** "0s", "30s", "1m", "5m" */
export const delayLabel = (sec: number): string => (sec < 60 ? `${sec}s` : `${Math.round(sec / 60)}m`)

/** Frames a second kept: fewer the longer the delay, so 5 minutes still fits in a phone's memory. */
export const replayRate = (d: Delay): number => (d <= 60 ? 12 : d <= 120 ? 8 : 5)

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
