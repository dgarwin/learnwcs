// The drill player's screen: the camera on is always a recording of your run
// (Start recording). A take is saved to the phone as it ends (Stop, Complete,
// or flipping the camera): a download, or on an iPhone
// the share sheet's Save Video. Leaving the drill partway (Exit) throws it
// away. Nothing is uploaded. The camera lives for the
// whole session, so a take still recording when the drill moves on is kept.
import { useEffect, useRef, useState } from 'react'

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

/** off: nothing running; on: recording. */
export type ScreenPhase = 'off' | 'starting' | 'on' | 'paused'

export interface RunCamera {
  /** Whether this browser can do it at all, and whether you allowed the camera. */
  access: 'ok' | 'denied' | 'unsupported'
  phase: ScreenPhase
  /** Whether the camera on records a take (always, where it can). */
  record: boolean
  /** What the current run is doing (fixed when it starts). */
  live: { take: boolean }
  /** Which camera: the front one ('user', mirrored) or the back one ('environment'). */
  facing: Facing
  stream: MediaStream | null
  takes: Take[]
  /** When the current run began (performance clock), for its badge. */
  since: number
  setRecord: (on: boolean) => void
  /** Front to back or back to front. Running, it switches straight away (a take so far is kept). */
  flip: () => void
  start: (step: number, title: string) => Promise<void>
  pause: () => void
  resume: () => void
  /** Ends the take (it's kept) and turns the camera off. */
  stop: () => void
  /** The drill is over: a take ends there. */
  endDrill: () => void
  /** Ends everything and turns the camera off. Takes are kept (and saved). */
  close: () => void
  /** Leaving partway: ends everything, and a take still running isn't saved. */
  discard: () => void
}

const FACING_KEY = '8bit.cameraFacing'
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

async function openCamera(withSound: boolean, facing: Facing): Promise<MediaStream> {
  // No size asked for: a phone crops (zooms) its camera to fit one, and you
  // need the whole of you in frame. The front or back camera, as wide as it goes.
  const video = { facingMode: facing }
  let s: MediaStream
  try {
    // Sound too when recording, so the music is on the take.
    s = await navigator.mediaDevices.getUserMedia({ video, audio: withSound })
  } catch (e) {
    if (!withSound || (e instanceof Error && e.name === 'NotAllowedError')) throw e
    s = await navigator.mediaDevices.getUserMedia({ video, audio: false })
  }
  await zoomAllTheWayOut(s)
  return s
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

export function useRunCamera(): RunCamera {
  const [access, setAccess] = useState<RunCamera['access']>(() => (cameraSupported() ? 'ok' : 'unsupported'))
  const [phase, setPhase] = useState<ScreenPhase>('off')
  // The camera on is always recording.
  const [record, setRecordState] = useState(() => recorderSupported())
  const [live, setLive] = useState({ take: false })
  const [facing, setFacingState] = useState<Facing>(() => (read(FACING_KEY) === 'environment' ? 'environment' : 'user'))
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [takes, setTakes] = useState<Take[]>([])
  const [since, setSince] = useState(0)

  // Everything the actions touch lives in refs, so the actions are made once.
  const r = useRef({
    stream: null as MediaStream | null,
    rec: null as MediaRecorder | null,
    record,
    running: false,
    facing,
    step: 0,
    title: '',
    takes: [] as Take[],
    nextId: 1,
    /** Leaving partway: the take that ends now isn't saved. */
    discarding: false,
  })
  useEffect(() => {
    r.current.takes = takes
    r.current.record = record
  })

  const [actions] = useState(() => {
    const s = r.current
    const stopStream = () => {
      s.stream?.getTracks().forEach((t) => t.stop())
      s.stream = null
      setStream(null)
    }
    const endTake = () => {
      const rec = s.rec
      s.rec = null
      if (rec && rec.state !== 'inactive') rec.stop()
    }
    // Stopping lets go of the camera itself too: its light goes off, and Start opens it again.
    const stopAll = () => {
      endTake()
      stopStream()
      s.running = false
      setLive({ take: false })
      setPhase('off')
    }
    const a = {
      setRecord(on: boolean) {
        if (on && !recorderSupported()) return
        s.record = on
        setRecordState(on)
      },
      flip() {
        const next: Facing = s.facing === 'user' ? 'environment' : 'user'
        s.facing = next
        setFacingState(next)
        write(FACING_KEY, next)
        if (!s.running) return
        // Running: stop (a take so far is saved) and start again on the other camera.
        stopAll()
        void a.start(s.step, s.title)
      },
      async start(step: number, title: string) {
        // No recorder, no camera: it's never on without recording.
        if (!cameraSupported() || !recorderSupported() || s.running) return
        const recording = s.record && recorderSupported()
        let st = s.stream
        // A take wants sound.
        if (st && recording && st.getAudioTracks?.().length === 0) {
          stopStream()
          st = null
        }
        if (!st) {
          setPhase('starting')
          try {
            st = await openCamera(recording, s.facing)
          } catch (e) {
            setPhase('off')
            setAccess(e instanceof Error && e.name === 'NotAllowedError' ? 'denied' : 'unsupported')
            return
          }
          s.stream = st
          setStream(st)
        }
        setAccess('ok')
        s.step = step
        s.title = title
        const started = performance.now()
        const startedAt = Date.now()
        if (recording) {
          const mime = pickMime()
          const rec = new MediaRecorder(st, mime ? { mimeType: mime } : undefined)
          const chunks: Blob[] = []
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
          s.rec = rec
        }
        s.running = true
        setLive({ take: recording })
        setSince(started)
        setPhase('on')
      },
      pause() {
        if (s.rec?.state === 'recording') s.rec.pause()
        if (s.running) setPhase('paused')
      },
      resume() {
        if (s.rec?.state === 'paused') s.rec.resume()
        if (s.running) setPhase('on')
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

  return { access, phase, record, live, facing, stream, takes, since, ...actions }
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
