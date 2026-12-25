import { BackLink } from '../../ui/BackLink.tsx'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useDataClient } from '../../data/context.ts'
import { keys, useAddFriend, useMe } from '../../data/hooks.ts'
import { Icon } from '../../pixel/icons.tsx'
import { journey, journeyOnce } from '../onboarding/journey.ts'
import { MyCode } from '../share/MyCode.tsx'
import { createDecoder } from './decode.ts'
import { parseScan, type ScanTarget } from './parse.ts'
import '../share/share.css'
import './scan.css'

type Camera = 'starting' | 'on' | 'none'
type Phase = { kind: 'idle' } | { kind: 'busy'; text: string } | { kind: 'error'; text: string }

const SCAN_EVERY_MS = 250

const hasCamera = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

/**
 * S13. Scan a code: a friend's dance card adds them, an event poster adds the
 * event. The camera reads codes with BarcodeDetector, or zxing where the
 * browser has none; without a camera the code can be typed.
 */
export function Scan() {
  const me = useMe()
  const client = useDataClient()
  const qc = useQueryClient()
  const addFriend = useAddFriend()
  const navigate = useNavigate()
  const video = useRef<HTMLVideoElement>(null)
  const handling = useRef(false)
  const [camera, setCamera] = useState<Camera>(hasCamera() ? 'starting' : 'none')
  const [typing, setTyping] = useState(!hasCamera())
  const [code, setCode] = useState('')
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [myCode, setMyCode] = useState(false)

  useEffect(() => {
    journey('scan_opened')
  }, [])

  const go = useCallback(async (t: ScanTarget) => {
    let target = t
    if (target.kind === 'either') {
      // Typed text that could be a handle or an event code: a dancer wins if there is one.
      const h = target.handle
      const p = await qc.fetchQuery({ queryKey: keys.profile(h), queryFn: () => client.profile(h) }).catch(() => null)
      target = p ? { kind: 'user', handle: h } : { kind: 'event', code: target.code }
    }
    journeyOnce('scan_received', { kind: target.kind })
    // The code may be read before "me" has loaded: ask, rather than treat them as new.
    const mine = me.data ?? (await qc.fetchQuery({ queryKey: keys.me(), queryFn: () => client.me() }).catch(() => null))
    if (target.kind === 'event') {
      // EventAdded (WS-SOCIAL) adds the place; a new player makes a dancer first, then it's added.
      await navigate(mine ? `/e/code/${target.code}` : `/start?event=${target.code}`, { replace: true })
      return
    }
    if (target.kind !== 'user') return
    if (!mine) {
      await navigate(`/u/${target.handle}?via=qr`, { replace: true })
      return
    }
    if (target.handle === mine.handle) {
      setPhase({ kind: 'error', text: 'That’s your own code. Show it to a friend instead.' })
      return
    }
    setPhase({ kind: 'busy', text: `Adding @${target.handle}…` })
    const res = await addFriend.mutateAsync({ handle: target.handle, via: 'qr' })
    journey('friend_made', { from: target.handle, via: 'qr', created: res.created })
    await navigate(`/s/${res.friend.uid}`, { replace: true })
  }, [addFriend, client, me.data, navigate, qc])

  const handle = useCallback(async (raw: string) => {
    if (handling.current) return
    const t = parseScan(raw)
    if (!t) {
      setPhase({ kind: 'error', text: 'That code isn’t one of ours. Try a friend’s dance card or an event poster.' })
      return
    }
    handling.current = true
    try {
      await go(t)
    } catch (e) {
      const c = (e as { code?: string } | null)?.code
      setPhase({ kind: 'error', text: c === 'not_found' ? 'No one has that code. Check it and try again.' : 'That didn’t work just now. Please try again.' })
    } finally {
      handling.current = false
    }
  }, [go])

  const latest = useRef(handle)
  useEffect(() => {
    latest.current = handle
  }, [handle])

  // The camera: on while this screen is open, off when it closes.
  useEffect(() => {
    let stream: MediaStream | undefined
    let timer = 0
    let stopped = false
    const md = hasCamera() ? navigator.mediaDevices : undefined
    if (!md) return
    void (async () => {
      try {
        stream = await md.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        const v = video.current
        if (!v) return
        v.srcObject = stream
        void v.play().catch(() => {})
        setCamera('on')
        const decoder = await createDecoder()
        const tick = async () => {
          if (stopped) return
          if (!handling.current && v.readyState >= 2) {
            const text = await decoder.decode(v)
            if (text && !stopped) await latest.current(text)
          }
          if (!stopped) timer = window.setTimeout(() => void tick(), SCAN_EVERY_MS)
        }
        void tick()
      } catch {
        if (stopped) return
        setCamera('none')
        setTyping(true)
      }
    })()
    return () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void handle(code)
  }

  return (
    <main className="screen scan" data-testid="screen-scan">
      <div className="scan-top">
        <BackLink fallback="/friends"><Icon name="back" size={20} /></BackLink>
        <div className="scan-tabs" role="group" aria-label="Scan or show my code">
          <button type="button" className="scan-tab" aria-pressed={!myCode} onClick={() => setMyCode(false)}>Scan</button>
          {me.data ? (
            <button
              type="button"
              className="scan-tab"
              aria-pressed={myCode}
              onClick={() => {
                journey('my_code_shown', { from: 'scan' })
                setMyCode(true)
              }}
            >
              My code
            </button>
          ) : (
            <Link to="/start" className="scan-tab">My code</Link>
          )}
        </div>
        <span style={{ width: 'var(--tap)' }} aria-hidden="true" />
      </div>
      <div className="scan-view" data-camera={camera}>
        <video ref={video} className="scan-video" muted playsInline aria-hidden="true" />
        <span className="scan-note">{camera === 'none' ? 'No camera here' : camera === 'on' ? '' : 'Starting the camera…'}</span>
        <div className="scan-frame" aria-hidden="true"><i /><i /><i /><i /><b /></div>
      </div>
      <div className="scan-say">
        <h1 className="scan-h1">Point at a code</h1>
        <p>A friend’s dance card adds them to your world. An event poster adds the event.</p>
      </div>
      {phase.kind === 'busy' && <p className="muted" aria-live="polite" style={{ textAlign: 'center', margin: 0 }}>{phase.text}</p>}
      {phase.kind === 'error' && <p className="scan-alert" role="alert">{phase.text}</p>}
      {typing ? (
        <form className="stack" onSubmit={submit} aria-label="Type a code">
          <label className="field">
            <span className="label">Type the code or link under it</span>
            <input
              className="input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="BOPNIGHT or @maya"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <button type="submit" className="btn btn-block" disabled={!code.trim() || phase.kind === 'busy'}>Add to my world</button>
        </form>
      ) : (
        <button type="button" className="btn btn-block scan-type" onClick={() => setTyping(true)}>Type a code instead</button>
      )}
      {myCode && me.data && <MyCode me={me.data} onClose={() => setMyCode(false)} />}
    </main>
  )
}
