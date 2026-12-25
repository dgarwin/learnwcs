// Filming your run of a drill: the front camera, recorded on the phone with
// MediaRecorder. Nothing is uploaded: a take stays on this device until you
// save or share it yourself. The camera lives for the whole session, so a
// take still recording when the timer moves on is kept, not lost.
import { useEffect, useRef, useState } from 'react'

export interface Take {
  id: number
  /** Which step of the session it was filmed on, and that drill's name. */
  step: number
  title: string
  blob: Blob
  url: string
  seconds: number
}

export type CameraState = 'off' | 'starting' | 'live' | 'recording' | 'denied' | 'unsupported'

export interface RunCamera {
  state: CameraState
  stream: MediaStream | null
  takes: Take[]
  /** When the current take began (ms, performance clock), for its timer. */
  since: number
  /** Turns the camera on (asks for it the first time) and starts a take. */
  record: (step: number, title: string) => Promise<void>
  /** Ends the take; the camera stays on for the next one. */
  stop: () => void
  /** Holds the take while practice is paused. */
  hold: (paused: boolean) => void
  /** Ends any take and turns the camera off. Takes are kept. */
  close: () => void
}

export const cameraSupported = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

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

async function openCamera(): Promise<MediaStream> {
  const video = { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 } }
  try {
    // Sound too, so the music is on the take.
    return await navigator.mediaDevices.getUserMedia({ video, audio: true })
  } catch (e) {
    if (e instanceof Error && e.name === 'NotAllowedError') throw e
    return navigator.mediaDevices.getUserMedia({ video, audio: false })
  }
}

export function useRunCamera(): RunCamera {
  const [state, setState] = useState<CameraState>(() => (cameraSupported() ? 'off' : 'unsupported'))
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [takes, setTakes] = useState<Take[]>([])
  const [since, setSince] = useState(0)
  const streamRef = useRef<MediaStream | null>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const nextId = useRef(1)
  const takesRef = useRef<Take[]>([])

  useEffect(() => {
    takesRef.current = takes
  })

  const endTake = () => {
    const rec = recRef.current
    recRef.current = null
    if (rec && rec.state !== 'inactive') rec.stop()
  }
  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setStream(null)
  }

  // Leaving the player: the camera goes off and the takes' memory is let go.
  useEffect(() => () => {
    endTake()
    streamRef.current?.getTracks().forEach((t) => t.stop())
    for (const t of takesRef.current) URL.revokeObjectURL(t.url)
  }, [])

  // Made once, so effects can depend on them: they only touch refs and setters.
  const [actions] = useState<Pick<RunCamera, 'record' | 'stop' | 'hold' | 'close'>>(() => ({
    async record(step, title) {
      if (!cameraSupported() || recRef.current) return
      let s = streamRef.current
      if (!s) {
        setState('starting')
        try {
          s = await openCamera()
        } catch (e) {
          setState(e instanceof Error && e.name === 'NotAllowedError' ? 'denied' : 'unsupported')
          return
        }
        streamRef.current = s
        setStream(s)
      }
      const mime = pickMime()
      const rec = new MediaRecorder(s, mime ? { mimeType: mime } : undefined)
      const chunks: Blob[] = []
      const started = performance.now()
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
        setTakes((ts) => [...ts, { id: nextId.current++, step, title, blob, url: URL.createObjectURL(blob), seconds }])
      }
      rec.start(1000)
      recRef.current = rec
      setSince(started)
      setState('recording')
    },
    stop() {
      endTake()
      if (streamRef.current) setState('live')
    },
    hold(paused) {
      const rec = recRef.current
      if (!rec) return
      if (paused && rec.state === 'recording') rec.pause()
      if (!paused && rec.state === 'paused') rec.resume()
    },
    close() {
      endTake()
      stopStream()
      setState((s) => (s === 'denied' || s === 'unsupported' ? s : 'off'))
    },
  }))
  return { state, stream, takes, since, ...actions }
}

const fileName = (t: Take) => {
  const slug = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'drill'
  return `${slug}-take-${t.id}.${t.blob.type.includes('mp4') ? 'mp4' : 'webm'}`
}

/** Saves a take: the share sheet where it takes files (Save Video on a phone), else a download. */
export async function saveTake(t: Take): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([t.blob], fileName(t), { type: t.blob.type })
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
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
