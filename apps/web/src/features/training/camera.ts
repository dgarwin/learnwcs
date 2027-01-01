// The drill player's screen: Start turns the camera on. Rec (off to begin
// with) records a take, with sound; Delay shows you 30 s to 5 min behind, like
// a coaching mirror. A take is saved to the phone as it ends (Rec off, Stop,
// Complete, or flipping the camera): a download, or on an iPhone the share
// sheet's Save Video. Leaving the drill partway (Exit) throws it
// away. Nothing is uploaded. The camera lives for the
// whole session, so a take still recording when the drill moves on is kept.
import { useEffect, useRef, useState } from 'react'
import { DelayBuffer, nextDelay, replayRate, isDelay, type Delay } from './delay.ts'

export interface Take {
  id: number
  /** Which step of the session it was filmed on, and that drill's name. */
  step: number
  title: string
  blob: Blob
  url: string
  seconds: number
  /** When it started recording (ms since 1970), for its file name. */
  at: number
  /** Saved to the phone as it ended: saving now, downloaded, shared (Save Video), or not (cancelled or failed: Save is still there). */
  saved?: 'saving' | 'shared' | 'downloaded' | 'cancelled'
}

/** off: the camera is off; on: it's on (recording or not); paused: the take and the replay are held. */
export type ScreenPhase = 'off' | 'starting' | 'on' | 'paused'

export interface RunCamera {
  /** Whether this browser can do it at all, and whether you allowed the camera. */
  access: 'ok' | 'denied' | 'unsupported'
  phase: ScreenPhase
  /** Rec: whether a take is recording (or will, once the camera is on). Off to begin with. */
  record: boolean
  /** Whether a take is really running now. */
  live: { take: boolean }
  /** Delay: how far behind the screen shows you, in seconds (0: live). */
  delay: Delay
  /** Which camera: the front one ('user', mirrored) or the back one ('environment'). */
  facing: Facing
  stream: MediaStream | null
  takes: Take[]
  /** When the current take began (performance clock), for its clock. */
  since: number
  /** When the replay (re)started, for its countdown. */
  replaySince: number
  /** Rec on or off. On with the camera running, a take starts; off, it ends (and is saved). */
  setRecord: (on: boolean) => void
  /** The next delay: 0s, 30s, 1m, 2m, 5m, then back to 0s. */
  cycleDelay: () => void
  /** The canvas the replay draws on. */
  replayCanvas: (el: HTMLCanvasElement | null) => void
  /** Front to back or back to front. Running, it switches straight away (a take so far is kept). */
  flip: () => void
  start: (step: number, title: string) => Promise<void>
  pause: () => void
  resume: () => void
  /** Ends the take (it's kept) and the replay, and turns the camera off. */
  stop: () => void
  /** The drill is over: a take ends there. */
  endDrill: () => void
  /** Ends everything and turns the camera off. Takes are kept (and saved). */
  close: () => void
  /** Leaving partway: ends everything, and a take still running isn't saved. */
  discard: () => void
}

const FACING_KEY = '8bit.cameraFacing'
const DELAY_KEY = '8bit.replayDelay'
export type Facing = 'user' | 'environment'
const read = (k: string) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v)
  } catch {
    // Private mode: it just isn't remembered.
  }
}

export const cameraSupported = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
export const recorderSupported = () => typeof MediaRecorder !== 'undefined'

/** The first format this browser can record: mp4 on Safari, webm elsewhere. */
function pickMime(): string | undefined {
  for (const m of ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m
    } catch {
      return undefined
    }
  }
  return undefined
}

/** The microphone as a camera app uses it: the room as it is, music and all. */
export const MUSIC_AUDIO: MediaTrackConstraints = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }

async function openCamera(facing: Facing): Promise<MediaStream> {
  // No size asked for: a phone crops (zooms) its camera to fit one, and you
  // need the whole of you in frame. The front or back camera, as wide as it goes.
  const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false })
  await zoomAllTheWayOut(s)
  return s
}

/**
 * The microphone, only while a take records. Asked for as a camera app does:
 * no echo cancelling, noise suppression or automatic volume. Those are for
 * calls, and they put the phone in call mode: the music you're dancing to goes
 * quiet and thin. No microphone (or not allowed): the take is silent.
 */
async function openMic(): Promise<MediaStream | null> {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: MUSIC_AUDIO, video: false })
  } catch {
    return null
  }
}
/** Where the camera can zoom (Chrome on Android), start at its widest. */
export async function zoomAllTheWayOut(s: MediaStream): Promise<void> {
  const track = s.getVideoTracks?.()[0]
  const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { zoom?: { min: number } }) | undefined
  if (!track || !caps?.zoom || typeof caps.zoom.min !== 'number') return
  try {
    await track.applyConstraints({ advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet] })
  } catch {
    // Not allowed here: the camera's own default it is.
  }
}

/** Replay frames are kept this tall: plenty for a phone screen, and 5 minutes of them fit in memory. */
const replayHeight = (delay: Delay) => (delay > 60 ? 320 : 480)

export function useRunCamera(): RunCamera {
  const [access, setAccess] = useState<RunCamera['access']>(() => (cameraSupported() ? 'ok' : 'unsupported'))
  const [phase, setPhase] = useState<ScreenPhase>('off')
  // Rec is off until you turn it on.
  const [record, setRecordState] = useState(false)
  const [live, setLive] = useState({ take: false })
  const [delay, setDelayState] = useState<Delay>(() => {
    const d = Number(read(DELAY_KEY))
    return isDelay(d) ? d : 0
  })
  const [facing, setFacingState] = useState<Facing>(() => (read(FACING_KEY) === 'environment' ? 'environment' : 'user'))
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [takes, setTakes] = useState<Take[]>([])
  const [since, setSince] = useState(0)
  const [replaySince, setReplaySince] = useState(0)

  // Everything the actions touch lives in refs, so the actions are made once.
  const r = useRef({
    stream: null as MediaStream | null,
    mic: null as MediaStream | null,
    rec: null as MediaRecorder | null,
    record: false,
    delay,
    running: false,
    paused: false,
    facing,
    step: 0,
    title: '',
    takes: [] as Take[],
    nextId: 1,
    /** Leaving partway: the take that ends now isn't saved. */
    discarding: false,
    /** Bumped whenever a take ends, so a take still waiting for its microphone knows. */
    takeGen: 0,
    // Replay
    buffer: new DelayBuffer<Blob>(),
    grab: null as HTMLVideoElement | null,
    grabCanvas: null as HTMLCanvasElement | null,
    shown: null as HTMLCanvasElement | null,
    capture: 0,
    raf: 0,
    drawn: null as Blob | null,
  })
  useEffect(() => {
    r.current.takes = takes
  })

  const [actions] = useState(() => {
    const s = r.current
    const stopStream = () => {
      s.stream?.getTracks().forEach((t) => t.stop())
      s.stream = null
      setStream(null)
    }
    const endTake = () => {
      s.takeGen++
      const rec = s.rec
      s.rec = null
      if (rec && rec.state !== 'inactive') rec.stop()
      s.mic?.getTracks().forEach((t) => t.stop())
      s.mic = null
      setLive({ take: false })
    }
    const startTake = async () => {
      if (!recorderSupported() || !s.stream || s.rec) return
      const gen = ++s.takeGen
      const mic = await openMic()
      // Rec went off, or the camera did, while the microphone was asked for.
      if (gen !== s.takeGen || !s.stream || !s.record) {
        mic?.getTracks().forEach((t) => t.stop())
        return
      }
      s.mic = mic
      const both = new MediaStream([...s.stream.getVideoTracks(), ...(mic?.getAudioTracks?.() ?? [])])
      const mime = pickMime()
      let rec: MediaRecorder
      try {
        rec = new MediaRecorder(both, mime ? { mimeType: mime } : undefined)
      } catch {
        // Not with sound here: the picture alone.
        rec = new MediaRecorder(new MediaStream(s.stream.getVideoTracks()), mime ? { mimeType: mime } : undefined)
      }
      const { step, title } = s
      const chunks: Blob[] = []
      const started = performance.now()
      const startedAt = Date.now()
      let pausedFor = 0
      let pausedAt = 0
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data)
      }
      rec.onpause = () => {
        pausedAt = performance.now()
      }
      rec.onresume = () => {
        pausedFor += performance.now() - pausedAt
      }
      rec.onstop = () => {
        if (!chunks.length) return
        const blob = new Blob(chunks, { type: rec.mimeType || mime || 'video/webm' })
        const seconds = Math.max(1, Math.round((performance.now() - started - pausedFor) / 1000))
        const take: Take = { id: s.nextId++, step, title, blob, url: URL.createObjectURL(blob), seconds, at: startedAt, saved: s.discarding ? undefined : 'saving' }
        setTakes((ts) => [...ts, take])
        if (s.discarding) return
        // Straight to the phone.
        void saveTake(take, 'auto').then((saved) => setTakes((ts) => ts.map((t) => (t.id === take.id ? { ...t, saved } : t))))
      }
      rec.start(1000)
      if (s.paused) rec.pause()
      s.rec = rec
      setSince(started)
      setLive({ take: true })
    }
    const endReplay = () => {
      clearInterval(s.capture)
      cancelAnimationFrame(s.raf)
      s.capture = 0
      s.raf = 0
      s.buffer.clear()
      s.drawn = null
      if (s.grab) s.grab.srcObject = null
      s.grab = null
    }
    const startReplay = (st: MediaStream) => {
      const v = document.createElement('video')
      v.muted = true
      v.playsInline = true
      try {
        v.srcObject = st
      } catch {
        // Nothing to grab here; the replay just stays dark.
      }
      try {
        void Promise.resolve(v.play()).catch(() => {})
      } catch {
        // It plays when it can.
      }
      s.grab = v
      const c = (s.grabCanvas ??= document.createElement('canvas'))
      const d = s.delay
      let busy = false
      // A small JPEG several times a second, kept only as long as the delay needs.
      s.capture = window.setInterval(() => {
        if (busy || s.paused || !v.videoWidth) return
        const h = Math.min(replayHeight(d), v.videoHeight)
        const w = Math.round((v.videoWidth / v.videoHeight) * h)
        if (c.width !== w || c.height !== h) {
          c.width = w
          c.height = h
        }
        c.getContext('2d')?.drawImage(v, 0, 0, w, h)
        const t = performance.now()
        busy = true
        c.toBlob((b) => {
          busy = false
          if (b && s.grab === v) s.buffer.push(t, b)
        }, 'image/jpeg', 0.6)
      }, 1000 / replayRate(d))
      // Show the frame from `delay` seconds ago.
      const tick = () => {
        s.raf = requestAnimationFrame(tick)
        if (s.paused || !s.shown) return
        const b = s.buffer.at(performance.now(), d * 1000)
        if (!b || b === s.drawn) return
        s.drawn = b
        const out = s.shown
        void createImageBitmap(b).then((bmp) => {
          if (s.drawn !== b) return bmp.close()
          if (out.width !== bmp.width || out.height !== bmp.height) {
            out.width = bmp.width
            out.height = bmp.height
          }
          out.getContext('2d')?.drawImage(bmp, 0, 0)
          bmp.close()
        }, () => {})
      }
      s.raf = requestAnimationFrame(tick)
    }
    /** Running: the replay again from now, at the delay set (none at 0s). */
    const rereplay = () => {
      endReplay()
      if (!s.running || !s.stream) return
      if (s.delay > 0) startReplay(s.stream)
      setReplaySince(performance.now())
    }
    // Stopping lets go of the camera itself too: its light goes off, and Start opens it again.
    const stopAll = () => {
      endTake()
      endReplay()
      stopStream()
      s.running = false
      s.paused = false
      setPhase('off')
    }
    const a = {
      setRecord(on: boolean) {
        if (on && !recorderSupported()) return
        s.record = on
        setRecordState(on)
        if (!s.running) return
        if (on) void startTake()
        else endTake()
      },
      cycleDelay() {
        const d = nextDelay(s.delay)
        s.delay = d
        setDelayState(d)
        write(DELAY_KEY, String(d))
        rereplay()
      },
      flip() {
        const next: Facing = s.facing === 'user' ? 'environment' : 'user'
        s.facing = next
        setFacingState(next)
        write(FACING_KEY, next)
        if (!s.running) return
        // Running: stop (a take so far is saved) and start again on the other camera, Rec and Delay as they were.
        stopAll()
        void a.start(s.step, s.title)
      },
      replayCanvas(el: HTMLCanvasElement | null) {
        s.shown = el
        s.drawn = null
      },
      async start(step: number, title: string) {
        if (!cameraSupported() || s.running) return
        s.step = step
        s.title = title
        let st = s.stream
        if (!st) {
          setPhase('starting')
          try {
            st = await openCamera(s.facing)
          } catch (e) {
            setPhase('off')
            setAccess(e instanceof Error && e.name === 'NotAllowedError' ? 'denied' : 'unsupported')
            return
          }
          s.stream = st
          setStream(st)
        }
        setAccess('ok')
        s.running = true
        s.paused = false
        setPhase('on')
        rereplay()
        if (s.record) void startTake()
      },
      pause() {
        if (!s.running) return
        if (s.rec?.state === 'recording') s.rec.pause()
        s.paused = true
        setPhase('paused')
      },
      resume() {
        if (!s.running) return
        if (s.rec?.state === 'paused') s.rec.resume()
        s.paused = false
        setPhase('on')
      },
      stop: stopAll,
      endDrill() {
        // The take ends with the drill (and is saved), and the camera with it.
        if (s.running || s.stream) stopAll()
      },
      close() {
        stopAll()
      },
      discard() {
        s.discarding = true
        stopAll()
      },
    }
    return a
  })

  // Leaving the player: the camera goes off and the takes' memory is let go.
  useEffect(() => () => {
    actions.close()
    for (const t of r.current.takes) URL.revokeObjectURL(t.url)
  }, [actions])

  return { access, phase, record, live, delay, facing, stream, takes, since, replaySince, ...actions }
}

const two = (n: number) => String(n).padStart(2, '0')

/** The drill's name and when the take started, in local time: anchor-triple-2026-12-31-14-32-05.mp4. */
export const fileName = (t: Pick<Take, 'title' | 'at' | 'blob'>) => {
  const slug = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'drill'
  const d = new Date(t.at)
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}-${two(d.getMinutes())}-${two(d.getSeconds())}`
  return `${slug}-${stamp}.${t.blob.type.includes('mp4') ? 'mp4' : 'webm'}`
}

/** The takes not on the phone yet: the ones whose save was cancelled or failed. */
export const unsavedTakes = (takes: readonly Take[]) => takes.filter((t) => t.saved === undefined || t.saved === 'cancelled')

/** An iPhone or iPad, where a web page can only put a video in Photos through the share sheet. */
const isApple = () => typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

/**
 * Saves a take: the share sheet where it takes files (Save Video on a phone),
 * else a download. 'auto' (as a take ends): a download straight away, but on
 * an iPhone the share sheet, the only way into Photos there.
 */
export async function saveTake(t: Take, how: 'tap' | 'auto' = 'tap'): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([t.blob], fileName(t), { type: t.blob.type })
  const share = how === 'tap' || isApple()
  if (share && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: t.title })
      return 'shared'
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'cancelled'
    }
  }
  const a = document.createElement('a')
  a.href = t.url
  a.download = fileName(t)
  document.body.append(a)
  a.click()
  a.remove()
  return 'downloaded'
}

export const takeClock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
