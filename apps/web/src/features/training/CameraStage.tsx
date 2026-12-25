// The drill player's camera: a viewfinder in place of your dancer. Record
// films your run of this drill; takes stay on the phone until you save them.
import { useEffect, useRef, useState } from 'react'
import { saveTake, takeClock, type RunCamera, type Take } from './camera.ts'

export function CameraStage({ cam, step, title }: { cam: RunCamera; step: number; title: string }) {
  const live = useRef<HTMLVideoElement>(null)
  const [watching, setWatching] = useState<Take | null>(null)
  const [now, setNow] = useState(0)
  const mine = cam.takes.filter((t) => t.step === step)
  const on = cam.state === 'live' || cam.state === 'recording'
  const recording = cam.state === 'recording'

  useEffect(() => {
    const v = live.current
    if (!v || v.srcObject === cam.stream) return
    try {
      v.srcObject = cam.stream
    } catch {
      // Not a stream this browser can show: the take still records.
    }
  }, [cam.stream, watching])

  // The take's running time, while it records.
  useEffect(() => {
    if (!recording) return
    const tick = () => setNow(performance.now())
    tick()
    const id = setInterval(tick, 500)
    return () => clearInterval(id)
  }, [recording])

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className={`drill-stage drill-camera${recording ? ' is-recording' : ''}`} data-testid="drill-camera">
        {watching ? (
          <video key={watching.id} className="camera-feed" src={watching.url} controls autoPlay playsInline data-testid="camera-take" />
        ) : on ? (
          <video ref={live} className="camera-feed is-mirrored" autoPlay muted playsInline aria-label="Your camera" />
        ) : (
          <div className="camera-off" aria-hidden="true">
            <svg viewBox="0 0 12 9" width="60" height="45" shapeRendering="crispEdges">
              <path d="M1 2h2l1-1h4l1 1h2v6H1z" fill="currentColor" opacity=".35" />
              <path d="M5 3h2v1h1v2H7v1H5V6H4V4h1z" fill="currentColor" />
            </svg>
          </div>
        )}
        <span className="cam-corner tl" /><span className="cam-corner tr" /><span className="cam-corner bl" /><span className="cam-corner br" />
        {recording && !watching && (
          <span className="cam-rec" role="status" data-testid="camera-rec">
            <span className="cam-dot" />REC {takeClock((now - cam.since) / 1000)}
          </span>
        )}
        {watching && <button type="button" className="chip cam-back" onClick={() => setWatching(null)}>Back to camera</button>}
      </div>

      <div className="row" style={{ gap: 8 }}>
        {recording ? (
          <button type="button" className="btn btn-block cam-stop" onClick={cam.stop} data-testid="camera-stop">■ Stop recording</button>
        ) : (
          <button
            type="button"
            className="btn btn-block"
            disabled={cam.state === 'starting' || cam.state === 'unsupported'}
            onClick={() => {
              setWatching(null)
              void cam.record(step, title)
            }}
            data-testid="camera-record"
          >
            <span className="cam-dot" aria-hidden="true" />
            {cam.state === 'starting' ? 'Opening camera…' : mine.length ? 'Record another take' : 'Record my run'}
          </button>
        )}
        {cam.state === 'live' && <button type="button" className="btn" style={{ whiteSpace: 'nowrap' }} onClick={cam.close}>Camera off</button>}
      </div>
      {cam.state === 'denied' && <p className="muted" role="alert" style={{ margin: 0 }}>The camera is blocked. Allow it for this site in your browser’s settings, then try again.</p>}
      {cam.state === 'unsupported' && <p className="muted" style={{ margin: 0 }}>This browser can’t record video. Try Chrome or Safari.</p>}
      {mine.length > 0 && <TakeList takes={mine} onWatch={setWatching} />}
      {cam.state === 'off' && !mine.length && <small className="muted">Film yourself doing the drill. Videos stay on your phone unless you save or share them.</small>}
    </div>
  )
}

/** Your takes: watch one here, or save it to your phone. */
export function TakeList({ takes, onWatch, withTitles }: { takes: Take[]; onWatch?: (t: Take) => void; withTitles?: boolean }) {
  const [msg, setMsg] = useState('')
  return (
    <ul className="stack take-list" style={{ gap: 6 }} aria-label="Your takes" data-testid="take-list">
      {takes.map((t, i) => (
        <li key={t.id} className="row take-row">
          <span className="grow">{withTitles ? <b>{t.title}</b> : <b>Take {i + 1}</b>} <span className="muted">· {takeClock(t.seconds)}</span></span>
          {onWatch && <button type="button" className="chip" onClick={() => onWatch(t)}>Watch</button>}
          <button
            type="button"
            className="chip"
            onClick={async () => {
              const out = await saveTake(t)
              setMsg(out === 'downloaded' ? 'Saved to your downloads.' : out === 'shared' ? 'Saved.' : '')
            }}
          >
            Save
          </button>
        </li>
      ))}
      {msg && <li className="muted" role="status">{msg}</li>}
    </ul>
  )
}
