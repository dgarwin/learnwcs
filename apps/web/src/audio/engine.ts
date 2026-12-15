// Synthesised swing groove + beat clock. No audio files: everything is
// generated with Web Audio so the app stays a single static bundle.
//
// Beat numbering: beat 0 is a DOWN beat (count "1"). Odd beat indices are UP
// beats (counts 2, 4, 6) and carry the tick, which is the sound learners are
// told to listen for.

export type BeatListener = (beat: number) => void

const LOOKAHEAD_S = 0.14
const TICK_MS = 25
const SWING = 2 / 3 // where the "&" sits inside a beat

// 12-bar blues, roots as semitone offsets from the key.
const BLUES = [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7]
const WALK = [0, 4, 7, 9]

class Groove {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  private timer: number | null = null
  private nextBeat = 0
  private startTime = 0
  private listeners = new Set<BeatListener>()
  private timeouts = new Set<number>()

  bpm = 92
  /** Increments on every start(), so a caller can tell whether the music playing is still theirs. */
  run = 0
  private bare = false
  playing = false
  muted = false

  /** Must be called from a user gesture (iOS unlock). */
  unlock() {
    if (!this.ctx) {
      const Ctor: typeof AudioContext =
        window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new Ctor({ latencyHint: 'interactive' })
      const comp = this.ctx.createDynamicsCompressor()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.9
      this.master.connect(comp).connect(this.ctx.destination)
      const len = this.ctx.sampleRate
      this.ctx.onstatechange = () => {
        // Sound came back (say, after a phone call): start the music again, in time with what it hears.
        if (this.ctx!.state === 'running' && this.playing) this.start(this.bpm, this.bare)
        this.onState?.(this.ctx!.state)
      }
      this.noise = this.ctx.createBuffer(1, len, len)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
  }

  /** For analytics: everything about the sound right now. `ctx` is the browser's audio state ("running", "suspended", "interrupted"). */
  status() {
    return {
      ctx: this.ctx?.state ?? 'none',
      silent: this.silent,
      playing: this.playing,
      muted: this.muted,
      bpm: this.bpm,
      run: this.run,
      beat: Math.round(this.position() * 1000) / 1000,
      latencyMs: Math.round(this.latency() * 1000),
    }
  }
  /** Called whenever the browser changes the audio state, e.g. iOS interrupting it. */
  onState: ((state: string) => void) | null = null

  get spb() {
    return 60 / this.bpm
  }

  private latency() {
    if (!this.ctx) return 0
    return (this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0)
  }

  /** True while the beat is kept by the page's clock because the browser's audio is not running. */
  get silent() {
    return !this.ctx || this.ctx.state !== 'running'
  }

  /**
   * Position in beats of what the listener is hearing right now. Negative during lead-in.
   * Without working audio (blocked, unsupported, interrupted) the beat still goes on, timed by the page's clock,
   * so every exercise can be played by watching the beat instead of hearing it.
   */
  position(): number {
    if (!this.playing) return 0
    if (this.silent) return (performance.now() - this.wallStart) / 1000 / this.spb
    return (this.ctx!.currentTime - this.latency() - this.startTime) / this.spb
  }
  private wallStart = 0

  /** `bare` plays only the boom and the tick, with no bass or hi-hat on top. */
  start(bpm?: number, bare = false) {
    try {
      this.unlock()
    } catch {
      /* no Web Audio at all: the beat still runs on the page's clock */
    }
    this.stop()
    if (bpm) this.bpm = bpm
    this.bare = bare
    this.run++
    this.playing = true
    this.nextBeat = 0
    this.wallStart = performance.now() + 120
    if (!this.ctx) return
    this.startTime = this.ctx.currentTime + 0.12
    this.timer = window.setInterval(() => this.tick(), TICK_MS)
    this.tick()
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
    this.timeouts.forEach((t) => window.clearTimeout(t))
    this.timeouts.clear()
    this.playing = false
  }

  setMuted(m: boolean) {
    this.muted = m
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.02)
  }

  onBeat(fn: BeatListener) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  /** Play a single down beat (boom) or up beat (tick) right now. */
  hit(kind: 'boom' | 'tick') {
    this.unlock()
    if (!this.ctx) return
    const t = this.ctx.currentTime + 0.03
    if (kind === 'boom') this.kick(t)
    else this.clap(t)
  }

  /** One-shot tick, used for call-and-response examples and tap feedback. */
  blip(atBeat?: number, hz = 880) {
    if (!this.ctx || !this.master) return
    const t = atBeat === undefined ? this.ctx.currentTime : this.startTime + atBeat * this.spb
    if (t < this.ctx.currentTime - 0.01) return
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.type = 'triangle'
    o.frequency.value = hz
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
    o.connect(g).connect(this.master)
    o.start(t)
    o.stop(t + 0.1)
  }

  private tick() {
    const ctx = this.ctx
    if (!ctx) return
    while (this.startTime + this.nextBeat * this.spb < ctx.currentTime + LOOKAHEAD_S) {
      const beat = this.nextBeat++
      const t = this.startTime + beat * this.spb
      this.scheduleBeat(beat, t)
      const delay = Math.max(0, (t + this.latency() - ctx.currentTime) * 1000)
      const id = window.setTimeout(() => {
        this.timeouts.delete(id)
        this.listeners.forEach((fn) => fn(beat))
      }, delay)
      this.timeouts.add(id)
    }
  }

  private scheduleBeat(beat: number, t: number) {
    const up = beat % 2 === 1
    if (up) this.clap(t)
    else this.kick(t)
    if (this.bare) return
    this.hat(t, 0.16)
    this.hat(t + this.spb * SWING, 0.09)
    // Walking bass over a 12-bar blues in A.
    const bar = Math.floor(beat / 4) % 12
    const semis = BLUES[bar] + WALK[beat % 4]
    this.bass(t, 110 * 2 ** (semis / 12))
    if (beat % 4 === 0) this.stab(t + this.spb * SWING, BLUES[bar])
  }

  private env(t: number, peak: number, decay: number) {
    const g = this.ctx!.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(peak, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    g.connect(this.master!)
    return g
  }

  private kick(t: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(170, t)
    o.frequency.exponentialRampToValueAtTime(52, t + 0.11)
    o.connect(this.env(t, 0.95, 0.24))
    o.start(t)
    o.stop(t + 0.26)
  }

  private noiseSrc(t: number, dur: number) {
    const s = this.ctx!.createBufferSource()
    s.buffer = this.noise
    s.start(t, Math.random() * 0.5, dur)
    return s
  }

  private clap(t: number) {
    const ctx = this.ctx!
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 2800
    f.Q.value = 1.2
    this.noiseSrc(t, 0.12).connect(f).connect(this.env(t, 0.85, 0.09))
    const o = ctx.createOscillator()
    o.type = 'triangle'
    o.frequency.value = 196
    o.connect(this.env(t, 0.25, 0.09))
    o.start(t)
    o.stop(t + 0.1)
  }

  private hat(t: number, vol: number) {
    const f = this.ctx!.createBiquadFilter()
    f.type = 'highpass'
    f.frequency.value = 7500
    this.noiseSrc(t, 0.05).connect(f).connect(this.env(t, vol, 0.045))
  }

  private bass(t: number, hz: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = hz
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 520
    o.connect(f).connect(this.env(t, 0.42, this.spb * 0.85))
    o.start(t)
    o.stop(t + this.spb)
  }

  private stab(t: number, root: number) {
    const ctx = this.ctx!
    for (const s of [0, 4, 10]) {
      const o = ctx.createOscillator()
      o.type = 'triangle'
      o.frequency.value = 220 * 2 ** ((root + s) / 12)
      o.connect(this.env(t, 0.07, 0.3))
      o.start(t)
      o.stop(t + 0.32)
    }
  }
}

export const groove = new Groove()

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) groove.stop()
  })
}
