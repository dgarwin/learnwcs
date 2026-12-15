// Gate 2 (Training): the drill player's BOOM/TICK badge stays in time within
// 30 ms of the audio clock over 60 s, and with audio blocked it keeps time on
// the page clock. The real groove engine (src/audio/engine.ts) runs against a
// fake AudioContext whose clock we drive: it drifts from the page clock,
// advances in render quanta, and records when each beat is scheduled to sound.
// Frames arrive at about 60 fps with jitter, as requestAnimationFrame would.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { badgeClock, beatInfo, BeatFollower, type BeatInfo } from '../src/features/training/beat.ts'

const QUANTUM = 128 / 48_000
const OUTPUT_LATENCY = 0.02
const BASE_LATENCY = 0.005

/** Anything: a callable, constructible, chainable stand-in for audio nodes and params. */
function stub(): unknown {
  const fn = function () {}
  return new Proxy(fn, {
    get: (_t, k) => (k === 'then' ? undefined : stub()),
    apply: () => stub(),
    set: () => true,
  })
}

interface FakeAudio {
  ctor: typeof AudioContext
  /** The audio hardware clock, in seconds since the context started. */
  setTime(sec: number): void
  /** Times (audio clock) at which oscillators were started: the beats the engine scheduled. */
  starts: number[]
  state: string
}

function fakeAudio(state: 'running' | 'suspended'): FakeAudio {
  const fake: FakeAudio = { ctor: null as unknown as typeof AudioContext, starts: [], state, setTime: () => {} }
  let time = 0
  fake.setTime = (sec) => {
    time = Math.floor(sec / QUANTUM) * QUANTUM // the clock moves a render quantum at a time
  }
  class Ctx {
    sampleRate = 8000
    outputLatency = OUTPUT_LATENCY
    baseLatency = BASE_LATENCY
    destination = stub()
    onstatechange: (() => void) | null = null
    get currentTime() {
      return time
    }
    get state() {
      return fake.state
    }
    resume() {
      return fake.state === 'running' ? Promise.resolve() : Promise.reject(new Error('blocked'))
    }
    createOscillator() {
      return new Proxy(stub() as object, {
        get: (_t, k) => (k === 'start' ? (t: number) => fake.starts.push(t) : k === 'then' ? undefined : stub()),
      })
    }
    createGain = () => stub()
    createDynamicsCompressor = () => stub()
    createBiquadFilter = () => stub()
    createBufferSource = () => stub()
    createBuffer = () => ({ getChannelData: () => new Float32Array(8000) })
  }
  fake.ctor = Ctx as unknown as typeof AudioContext
  return fake
}

/** ~60 fps: 16.7 ms ± 3 ms per frame, deterministic. */
function frames(seconds: number, seed = 1) {
  const out: number[] = []
  let t = 0
  let s = seed
  while (t < seconds * 1000) {
    s = (s * 16807) % 2147483647
    t += 1000 / 60 + ((s / 2147483647) * 6 - 3)
    out.push(t)
  }
  return out
}

async function freshGroove() {
  vi.resetModules()
  return (await import('../src/audio/engine.ts')).groove
}

describe('beat badge timing (Gate 2)', () => {
  let page = 0
  beforeEach(() => {
    page = 0
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    vi.spyOn(performance, 'now').mockImplementation(() => page)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('follows the audio clock within 30 ms over 60 s, even as it drifts from the page clock', async () => {
    const audio = fakeAudio('running')
    vi.stubGlobal('AudioContext', audio.ctor)
    const groove = await freshGroove()
    const bpm = 96
    const DRIFT = 1.0015 // the sound card runs 0.15% fast against the page clock: 90 ms over a minute
    const audioAt = (ms: number) => (ms / 1000) * DRIFT
    audio.setTime(audioAt(page))
    groove.start(bpm, true)

    const seen: { beat: BeatInfo; audio: number }[] = []
    const follower = new BeatFollower(badgeClock(groove, () => bpm, () => page), (b) => {
      if (b) seen.push({ beat: b, audio: audioAt(page) })
    })
    let last = 0
    for (const t of frames(61)) {
      page = t
      audio.setTime(audioAt(t))
      vi.advanceTimersByTime(t - last) // the engine's scheduler keeps scheduling sound
      last = t
      follower.frame()
    }
    groove.stop()

    // When each beat is heard: its scheduled start on the audio clock, plus the output latency.
    const heard = [...new Set(audio.starts)].sort((a, b) => a - b).map((t) => t + OUTPUT_LATENCY + BASE_LATENCY)
    const inMinute = seen.filter((s) => s.audio <= 60)
    expect(inMinute.length).toBeGreaterThanOrEqual(95) // 96 bpm for a minute
    let worst = 0
    for (const s of inMinute) {
      const want = heard[s.beat.beat]
      expect(want).toBeDefined()
      const err = s.audio - want
      expect(err).toBeGreaterThanOrEqual(-0.001) // never early
      worst = Math.max(worst, Math.abs(err))
    }
    expect(worst).toBeLessThanOrEqual(0.03)
    // BOOM on the down beats, TICK on the up beats, every beat once and in order.
    inMinute.forEach((s, i) => {
      expect(s.beat.beat).toBe(i)
      expect(s.beat.kind).toBe(i % 2 === 0 ? 'boom' : 'tick')
    })
    // The drift is real: a badge timed by the page clock alone would be this far off by the end of the minute.
    const pageOnlyErrorMs = (inMinute.length - 1) * (60 / bpm) * (1 - 1 / DRIFT) * 1000
    expect(pageOnlyErrorMs).toBeGreaterThan(30)
  })

  it('with audio blocked, keeps the beat on the page clock within 30 ms over 60 s', async () => {
    const audio = fakeAudio('suspended')
    vi.stubGlobal('AudioContext', audio.ctor)
    const groove = await freshGroove()
    const bpm = 92
    groove.start(bpm)
    expect(groove.silent).toBe(true)
    const startedAt = page

    const seen: { beat: BeatInfo; page: number }[] = []
    const follower = new BeatFollower(badgeClock(groove, () => bpm, () => page), (b) => {
      if (b) seen.push({ beat: b, page })
    })
    let last = 0
    for (const t of frames(61, 3)) {
      page = t
      audio.setTime(0) // a blocked context's clock does not move
      vi.advanceTimersByTime(t - last)
      last = t
      follower.frame()
    }
    groove.stop()

    const spb = 60_000 / bpm
    const leadIn = 120 // the engine starts the beat 120 ms after start(), on either clock
    const inMinute = seen.filter((s) => s.page <= 60_000)
    expect(inMinute.length).toBeGreaterThanOrEqual(90)
    for (const s of inMinute) {
      const want = startedAt + leadIn + s.beat.beat * spb
      expect(s.page - want).toBeGreaterThanOrEqual(0)
      expect(s.page - want).toBeLessThanOrEqual(30)
    }
  })

  it('with no Web Audio at all, and with the music off, the badge still keeps the drill tempo', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const groove = await freshGroove()
    expect(groove.playing).toBe(false)
    const bpm = 100
    const seen: number[] = []
    const follower = new BeatFollower(badgeClock(groove, () => bpm, () => page), (b) => {
      if (b) seen.push(page)
    })
    for (const t of frames(30, 5)) {
      page = t
      follower.frame()
    }
    const spb = 600
    seen.forEach((at, n) => {
      expect(at - n * spb).toBeGreaterThanOrEqual(0)
      expect(at - n * spb).toBeLessThanOrEqual(30)
    })
    expect(seen.length).toBeGreaterThanOrEqual(50)
  })
})

describe('beatInfo', () => {
  it('counts BOOM on even beats and TICK on odd ones, in 6-count groups', () => {
    expect(beatInfo(-0.2)).toBeNull()
    expect(beatInfo(0)).toEqual({ beat: 0, kind: 'boom', group: 0 })
    expect(beatInfo(1.99)).toEqual({ beat: 1, kind: 'tick', group: 0 })
    expect(beatInfo(2)).toEqual({ beat: 2, kind: 'boom', group: 1 })
    expect(beatInfo(5.5)).toEqual({ beat: 5, kind: 'tick', group: 2 })
    expect(beatInfo(6)).toEqual({ beat: 6, kind: 'boom', group: 0 })
  })
})
