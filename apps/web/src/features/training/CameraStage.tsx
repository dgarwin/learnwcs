// The drill player's parts: the drill's instructions or video and your takes;
// Start; and, once started, the screen (your camera) with Rec (a take) and
// Delay (you, a while ago).
// Pause / Resume and Stop sit at the bottom beside Complete (in full screen,
// in its own bar); a take also ends when the drill does, or the camera flips.
import { TUTORIAL_CLIPS } from '@8bit/shared'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSongTitle } from '../../data/hooks.ts'
import { DrillVideoView } from '../../media/index.ts'
import type { DrillVideo } from '../../media/video.ts'
import { cameraSupported, recorderSupported, saveTake, takeClock, type RunCamera, type Take } from './camera.ts'
import { delayLabel } from './delay.ts'

/**
 * Full screen for the camera: the browser's own where it allows it (not on an
 * iPhone, for anything but a bare video), and the whole app's screen either
 * way. Escape, or leaving the browser's full screen, ends it.
 */
function useFullScreen(box: { current: HTMLDivElement | null }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!on) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOn(false)
    }
    // The browser's full screen ended (its own gesture or Esc): ours ends too.
    const change = () => {
      if (!document.fullscreenElement) setOn(false)
    }
    document.addEventListener('keydown', key)
    document.addEventListener('fullscreenchange', change)
    document.body.classList.add('cam-full-open')
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('fullscreenchange', change)
      document.body.classList.remove('cam-full-open')
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {})
    }
  }, [on])
  return {
    on,
    enter() {
      setOn(true)
      const el = box.current
      try {
        void el?.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {})
      } catch {
        // Not here (an iPhone): the app's whole screen will do.
      }
    },
    exit() {
      setOn(false)
    },
  }
}

/** The screen: as big as the player can make it. */
export function PlayerScreen({ cam, watching, onBack }: { cam: RunCamera; watching: Take | null; onBack: () => void }) {
  const live = useRef<HTMLVideoElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const full = useFullScreen(box)
  // The front camera shows you as a mirror would; the back one as it is.
  const mirror = cam.facing === 'user' ? ' is-mirrored' : ''
  const [now, setNow] = useState(0)
  const running = cam.phase === 'on' || cam.phase === 'paused'
  const replay = running && cam.delay > 0
  const filling = replay && (now - cam.replaySince) / 1000 < cam.delay

  useEffect(() => {
    const v = live.current
    if (!v || v.srcObject === cam.stream) return
    try {
      v.srcObject = cam.stream
    } catch {
      // Not a stream this browser can show: the run still goes on.
    }
  })

  // The badge's clock, while running.
  useEffect(() => {
    if (!running || (!cam.live.take && !replay)) return
    const tick = () => setNow(performance.now())
    tick()
    const id = setInterval(tick, 500)
    return () => clearInterval(id)
  }, [running, cam.live.take, replay])

  const elapsed = Math.max(0, (now - cam.since) / 1000)
  return (
    <div
      ref={box}
      className={`player-screen${cam.phase === 'on' && cam.live.take ? ' is-recording' : ''}${full.on ? ' is-full' : ''}`}
      role={full.on ? 'dialog' : undefined}
      aria-modal={full.on || undefined}
      aria-label={full.on ? 'Camera, full screen' : undefined}
      data-testid="drill-camera"
    >
      {watching ? (
        <video key={watching.id} className="camera-feed" src={watching.url} controls autoPlay playsInline data-testid="camera-take" />
      ) : (
        <>
          {cam.stream && (!replay || filling) && (
            <video ref={live} className={`camera-feed${mirror}${filling ? ' is-dim' : ''}`} autoPlay muted playsInline aria-label="Your camera" />
          )}
          {replay && <canvas key={cam.replaySince} ref={cam.replayCanvas} className={`camera-feed${mirror}${filling ? ' is-hidden' : ''}`} aria-label={`You, ${delayLabel(cam.delay)} ago`} data-testid="replay-canvas" />}
          {!cam.stream && (
            <div className="camera-off">
              <svg viewBox="0 0 12 9" width="60" height="45" shapeRendering="crispEdges" aria-hidden="true">
                <path d="M1 2h2l1-1h4l1 1h2v6H1z" fill="currentColor" opacity=".35" />
                <path d="M5 3h2v1h1v2H7v1H5V6H4V4h1z" fill="currentColor" />
              </svg>
              <p>Starting the camera…</p>
            </div>
          )}
        </>
      )}
      <span className="cam-corner tl" /><span className="cam-corner tr" /><span className="cam-corner bl" /><span className="cam-corner br" />

      {watching && <button type="button" className="chip cam-back" onClick={onBack}>{running ? 'Back to camera' : 'Close'}</button>}
      {!watching && running && (
        <div className="cam-top">
          {/* The red dot only while it's really recording (not paused); no words, just the time. */}
          <span className="cam-rec" role="status" aria-label={cam.phase === 'paused' ? 'Paused' : cam.live.take ? 'Recording' : undefined} data-testid="camera-rec">
            {cam.live.take && cam.phase === 'on' && <span className="cam-dot is-blinking" data-testid="camera-rec-dot" />}
            {[
              cam.live.take ? takeClock(elapsed) : '',
              replay ? (filling ? `Replay in ${Math.ceil(cam.delay - Math.max(0, (now - cam.replaySince) / 1000))}s` : `${delayLabel(cam.delay)} behind`) : '',
            ].filter(Boolean).join(' · ')}
          </span>
          <span className="row" style={{ gap: 6 }}>
            <button type="button" className="chip" onClick={cam.flip} aria-label={flipLabel(cam.facing)} disabled={cam.phase === 'starting'} data-testid="camera-flip">⇄</button>
            {!full.on && <button type="button" className="chip" onClick={full.enter} aria-label="Full screen" data-testid="camera-full">⛶</button>}
          </span>
        </div>
      )}
      {!watching && running && <ScreenModes cam={cam} />}
      {full.on && (
        <div className="row cam-full-bar">
          {running && <RunButton cam={cam} testid="camera-full-run" />}
          {running && <StopButton cam={cam} onStop={full.exit} testid="camera-full-stop" />}
          <button type="button" className="btn grow" onClick={full.exit} data-testid="camera-full-exit">Exit full screen</button>
        </div>
      )}
    </div>
  )
}

/** Before the camera starts: why it can't, if it can't. */
export function CameraNote({ cam }: { cam: RunCamera }) {
  if (cam.access === 'unsupported') return <p className="muted cam-note">This browser can’t use the camera. Try Chrome or Safari.</p>
  if (cam.access === 'denied') return <p role="alert" className="cam-note">The camera is blocked. Allow it for this site in your browser’s settings, then try again.</p>
  return null
}

/** On the screen: Rec (a take, off to begin with) and Delay (0s, 30s, 1m, 2m, 5m, a tap each). */
function ScreenModes({ cam }: { cam: RunCamera }) {
  return (
    <div className="row cam-modes" role="group" aria-label="Camera">
      {recorderSupported() && (
        <button type="button" className={`chip cam-mode${cam.record ? ' is-on' : ''}`} aria-pressed={cam.record} onClick={() => cam.setRecord(!cam.record)} data-testid="mode-rec">
          <span className={`cam-dot${cam.record ? '' : ' is-off'}`} aria-hidden="true" />Rec
        </button>
      )}
      <button type="button" className={`chip cam-mode${cam.delay ? ' is-on' : ''}`} aria-label={`Delay ${delayLabel(cam.delay)}, tap to change`} onClick={cam.cycleDelay} data-testid="mode-delay">
        Delay {delayLabel(cam.delay)}
      </button>
      {/* Stop: the camera off (a take is saved), and the drill, Skip and Complete are back. */}
      <button type="button" className="chip cam-mode" onClick={cam.stop} data-testid="camera-stop">■ Stop</button>
    </div>
  )
}

/** Running: Pause, or Resume once paused. */
export function RunButton({ cam, testid = 'screen-run' }: { cam: RunCamera; testid?: string }) {
  return (
    <button type="button" className="btn grow player-run" onClick={() => (cam.phase === 'on' ? cam.pause() : cam.resume())} disabled={cam.phase === 'starting'} data-testid={testid}>
      {cam.phase === 'paused' ? '▶ Resume' : '❚❚ Pause'}
    </button>
  )
}

/** Ends the take (it's saved to the phone) and turns the camera off; Start is back. */
export function StopButton({ cam, onStop, testid = 'camera-stop' }: { cam: RunCamera; onStop?: () => void; testid?: string }) {
  return (
    <button type="button" className="btn grow player-stop" onClick={() => { onStop?.(); cam.stop() }} data-testid={testid}>
      ■ Stop
    </button>
  )
}

const flipLabel = (f: RunCamera['facing']) => (f === 'user' ? 'Use the back camera' : 'Use the front camera')

/** Starts the drill, and turns the camera on where there is one. */
export function StartButton({ cam, step, title, glow = false, onStart }: { cam: RunCamera; step: number; title: string; glow?: boolean; onStart?: () => void }) {
  return (
    <button
      type="button"
      className={glow ? 'btn grow player-start tutorial-glow' : 'btn grow player-start'}
      disabled={cam.phase === 'starting'}
      onClick={() => {
        onStart?.()
        if (cameraSupported() && cam.access !== 'unsupported') void cam.start(step, title)
      }}
      data-testid="screen-start"
    >
      <span className="cam-dot" aria-hidden="true" />
      {cam.phase === 'starting' ? 'Starting…' : 'Start'}
    </button>
  )
}

type Tab = 'video' | 'instructions' | 'takes'

/** Can this browser float a video over the page (picture in picture)? */
const pipSupported = () =>
  typeof document !== 'undefined' && document.pictureInPictureEnabled === true && typeof HTMLVideoElement.prototype.requestPictureInPicture === 'function'

/**
 * While recording: the drill's video floats in its own window (picture in
 * picture), as big as you like, over the camera. A button beside the tabs
 * opens and closes it; the video itself plays from a hidden player.
 */
function PopOutVideo({ video, title }: { video: DrillVideo; title: string }) {
  const el = useRef<HTMLVideoElement>(null)
  const [open, setOpen] = useState(false)
  const ours = video.url.startsWith(TUTORIAL_CLIPS)
  const src = ours ? new URL(video.url).pathname : video.url
  // Open or closed (also by the window's own close button).
  useEffect(() => {
    const v = el.current
    if (!v) return
    const enter = () => setOpen(true)
    const leave = () => {
      setOpen(false)
      v.pause()
    }
    v.addEventListener('enterpictureinpicture', enter)
    v.addEventListener('leavepictureinpicture', leave)
    return () => {
      v.removeEventListener('enterpictureinpicture', enter)
      v.removeEventListener('leavepictureinpicture', leave)
    }
  }, [])
  const toggle = async () => {
    const v = el.current
    if (!v) return
    try {
      if (document.pictureInPictureElement === v) {
        await document.exitPictureInPicture()
        return
      }
      await v.requestPictureInPicture()
      void v.play().catch(() => {})
    } catch {
      // Refused (still loading, or not allowed here): the tab stays put to try again.
    }
  }
  return (
    <>
      <button type="button" className="chip" onClick={() => void toggle()} data-testid="tab-video" data-pip={open ? 'open' : ''}>
        {open ? '✕ Close video' : `⧉ ${video.label ?? 'Video'}`}
      </button>
      <video
        ref={el}
        className="pip-source"
        src={src}
        muted={ours}
        loop={ours}
        playsInline
        preload="auto"
        aria-hidden="true"
        tabIndex={-1}
        aria-label={`${title} (video)`}
      />
    </>
  )
}

/** Under the screen: the instructions, or the drill's video (a button switches), and your takes. */
export function InfoPanel({ title, owner, where, objective, objectiveField, text, video, song, takes, onWatch, compact }: {
  title: string; owner?: string; where: ReactNode; objective?: string; text?: string; video: DrillVideo | null; takes: Take[]; onWatch: (t: Take) => void
  /** The drill's Spotify song, if it has one. */
  song?: string
  /** Squeezed under the screen while the camera runs; otherwise it has the room. */
  compact?: boolean
  /** Quick practice: the objective is yours to type, right here. */
  objectiveField?: ReactNode
}) {
  // Until you pick a tab: the video, or the instructions while the camera is on (the video is still a tap away, scaled to fit).
  const [picked, setTab] = useState<Tab | null>(null)
  const [wasCompact, setWasCompact] = useState(compact)
  if (wasCompact !== compact) {
    setWasCompact(compact)
    if (compact) setTab(null)
  }
  // Recording, a video file floats instead (picture in picture): the room under the camera is too small.
  const pip = !!compact && video?.file === 'video' && pipSupported()
  const tab: Tab = picked ?? (video && !compact ? 'video' : 'instructions')
  const shown: Tab = tab === 'video' && (!video || pip) ? 'instructions' : tab === 'takes' && !takes.length ? 'instructions' : tab
  const tabs: Tab[] = [...(video && !pip ? ['video' as const] : []), 'instructions', ...(takes.length ? ['takes' as const] : [])]
  return (
    <section className={`card stack player-info${compact ? ' is-compact' : ''}`} data-testid="current-drill">
      <div className="row player-info-head">
        <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
          <h2 className="drill-title">{title}</h2>
          <span className="muted"><span className="player-where" data-testid="player-where">{where}</span>{owner ? <> · <span className="owner-name">{owner}</span></> : null}</span>
        </span>
        <SpotifyButton song={song} />
      </div>
        {(tabs.length > 1 || pip) && (
          <span className="row" style={{ gap: 4 }}>
            {pip && video && <PopOutVideo video={video} title={title} />}
            {tabs.length > 1 && (
              <span className="row" role="tablist" aria-label="Show" style={{ gap: 4 }}>
                {tabs.map((t) => (
                  <button key={t} type="button" role="tab" className="chip" aria-selected={shown === t} onClick={() => setTab(t)} data-testid={`tab-${t}`}>
                    {t === 'video' ? (video?.label ?? 'Video') : t === 'instructions' ? 'Instructions' : `Takes (${takes.length})`}
                  </button>
                ))}
              </span>
            )}
          </span>
        )}
      <div className={shown === 'video' ? 'player-info-body is-video' : 'player-info-body'} role="tabpanel">
        {shown === 'video' && video && <DrillVideoView video={video} title={title} />}
        {shown === 'instructions' && (
          <>
            {objectiveField}
            {!objectiveField && objective && <p className="content-text player-objective" data-testid="player-objective"><b>Goal:</b> {objective}</p>}
            {text ? <p className="content-text">{text}</p> : !objective && !objectiveField && <p className="muted">No instructions for this drill.</p>}
          </>
        )}
        {shown === 'takes' && <TakeList takes={takes} onWatch={onWatch} />}
      </div>
    </section>
  )
}

/** Your takes: watch one on the screen, or save it to your phone. */
export function TakeList({ takes, onWatch, withTitles }: { takes: Take[]; onWatch?: (t: Take) => void; withTitles?: boolean }) {
  const [msg, setMsg] = useState('')
  return (
    <ul className="stack take-list" style={{ gap: 6 }} aria-label="Your takes" data-testid="take-list">
      {takes.map((t, i) => (
        <li key={t.id} className="row take-row">
          <span className="grow">
            {withTitles ? <b>{t.title}</b> : <b>Take {i + 1}</b>} <span className="muted">· {takeClock(t.seconds)}</span>
            {(t.saved === 'downloaded' || t.saved === 'shared') && <span className="muted take-saved" data-testid="take-saved"> · Saved to your phone</span>}
          </span>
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

/**
 * The drill's song in Spotify, by name (cut short when it's long); nothing
 * when the drill has no song. A plain link in a new tab: on a phone it opens
 * the Spotify app, and the music keeps playing when you come back here.
 */
export function SpotifyButton({ song }: { song?: string }) {
  const title = useSongTitle(song).data
  if (!song) return null
  return (
    <a
      className="chip spotify-btn"
      href={song}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={title ? `Play ${title} in Spotify` : 'Play the song in Spotify'}
      title={title ?? undefined}
      data-testid="spotify-open"
    >
      <svg viewBox="0 0 7 7" width="14" height="14" shapeRendering="crispEdges" aria-hidden="true">
        <path d="M3 0h3v4H5V2H4v4H1V4h2z" fill="currentColor" />
      </svg>
      <span className="spotify-title">{title ?? 'Song'}</span>
    </a>
  )
}
