import { BackLink } from '../../ui/BackLink.tsx'
import { useGoBack } from '../../ui/back.ts'
import { scoring, type CircuitDoc, type WithId } from '@8bit/shared'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useCircuit, useCircuitsById, useEvent, useItem, useLogSession, useMe, useShared, useUser } from '../../data/hooks.ts'
import { DrillVideoView, videoOf } from '../../media/index.ts'
import { Icon } from '../../ui/icons.tsx'
import { Status } from '../../ui/Screen.tsx'
import { CameraStage, TakeList } from './CameraStage.tsx'
import { useRunCamera, type RunCamera, type Take } from './camera.ts'
import { LogForm } from './LogForm.tsx'
import { SessionDone, type FinishedSession } from './SessionDone.tsx'
import {
  circuitPlan, clock, sharedPlan, decodeMix, deviceTz, itemPlan, lengthLabel, logPlan, mixPlan, parseMinutes, type Plan, type PlanStep, type PracticePick,
} from './plan.ts'
import './training.css'

/**
 * /train/play: S16 (drill in progress) and S18 (session done) as one flow.
 * What to play comes from the query: `?mix=` (what you chose on Practice,
 * plan.ts encodeMix), `?circuit=<id>`, `?item=<id>`, or `?mode=log&min=5` to
 * log practice you already did. Logging is the same screen and the same
 * session as doing it here: you just set the minutes.
 */
export function DrillPlay() {
  const [params] = useSearchParams()
  const circuitId = params.get('circuit')
  const itemId = params.get('item')
  const sharedId = params.get('shared')
  const mix = decodeMix(params.get('mix'))
  if (sharedId) return <SharedSource id={sharedId} />
  if (mix.length > 0) return <MixSource picks={mix} />
  if (circuitId) return <CircuitSource id={circuitId} />
  if (itemId) return <ItemSource id={itemId} />
  return <Session plan={logPlan()} minutes={parseMinutes(params.get('min'))} />
}

/** Practice's choices: the circuits are loaded first, so their steps can be laid out in order. */
function MixSource({ picks }: { picks: PracticePick[] }) {
  const ids = [...new Set(picks.flatMap((p) => (p.kind === 'circuit' ? [p.id] : [])))]
  const circuits = useCircuitsById(ids)
  if (!circuits.data) return <Frame title="Practice"><Status loading={circuits.isPending} error={circuits.error} /></Frame>
  const byId = new Map<string, WithId<CircuitDoc>>()
  for (const c of circuits.data) if (c) byId.set(c.id, c)
  const plan = mixPlan(picks, byId)
  if (plan.steps.length === 0) {
    return <Frame title="Practice"><p className="muted">These aren’t here any more. Pick something else on Practice.</p></Frame>
  }
  return <Session plan={plan} minutes={1} />
}

function CircuitSource({ id }: { id: string }) {
  const c = useCircuit(id)
  if (!c.data) {
    return (
      <Frame title="Collection">
        <Status loading={c.isPending} error={c.error} />
        {c.data === null && <p className="muted">This collection isn’t here any more.</p>}
      </Frame>
    )
  }
  return <Session plan={circuitPlan(c.data)} minutes={1} />
}

/** A share link's drill or collection: anyone can run it, signed in or not. */
function SharedSource({ id }: { id: string }) {
  const s = useShared(id)
  if (!s.data) {
    return (
      <Frame title="Practice">
        <Status loading={s.isPending} error={s.error} />
        {s.data === null && <p className="muted">This link doesn’t work any more.</p>}
      </Frame>
    )
  }
  return <Session plan={sharedPlan(id, s.data)} minutes={1} />
}

function ItemSource({ id }: { id: string }) {
  const it = useItem(id)
  if (!it.data) {
    return (
      <Frame title="Practice">
        <Status loading={it.isPending} error={it.error} />
        {it.data === null && <p className="muted">This isn’t here any more.</p>}
      </Frame>
    )
  }
  return <Session plan={itemPlan(it.data)} minutes={1} />
}

/** A plain full-screen frame with one h1, for loading and empty states. */
function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="screen" data-testid="screen-train-play">
      <div className="screen-head">
        <BackLink fallback="/train" label="Back"><Icon name="back" size={20} /></BackLink>
        <h1 className="grow">{title}</h1>
      </div>
      {children}
    </main>
  )
}

type Phase = { name: 'play'; index: number } | { name: 'log' } | { name: 'done' }

interface Watch {
  /** Practice banked before the current run. */
  banked: number
  /** When the current run started; null while paused. */
  since: number | null
}

/** Milliseconds of practice: counts only while playing and not paused. */
function useStopwatch() {
  const [w, setW] = useState<Watch>(() => ({ banked: 0, since: Date.now() }))
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (w.since === null) return
    const t = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [w.since])
  return {
    running: w.since !== null,
    /** For rendering: as of the last tick. */
    elapsed: w.banked + (w.since !== null ? Math.max(0, now - w.since) : 0),
    /** For event handlers: right now. */
    exact: () => w.banked + (w.since !== null ? Date.now() - w.since : 0),
    pause: () => setW((p) => (p.since === null ? p : { banked: p.banked + Date.now() - p.since, since: null })),
    resume: () => {
      setNow(Date.now())
      setW((p) => (p.since !== null ? p : { ...p, since: Date.now() }))
    },
  }
}

function Session({ plan: initial, minutes }: { plan: Plan; minutes: number }) {
  const goBack = useGoBack('/train')
  const log = useLogSession()
  const me = useMe()
  // Someone else's share, played signed out: nothing to save it to.
  const guest = !!initial.fromShare && !me.data
  const watch = useStopwatch()
  // Taken once: the session must not move under you if the library changes meanwhile.
  const [plan] = useState(initial)
  const [phase, setPhase] = useState<Phase>(plan.kind === 'log' ? { name: 'log' } : { name: 'play', index: 0 })
  const [startedAt] = useState(() => new Date().toISOString())
  const [stepStart, setStepStart] = useState(0)
  const done = useRef<string[]>([])
  const [finished, setFinished] = useState<FinishedSession | null>(null)
  const cam = useRunCamera()
  // A take holds while practice is paused.
  const { hold } = cam
  useEffect(() => hold(!watch.running), [hold, watch.running])

  /** Saves the session (users/{uid}/sessions/{id}) and shows S18. */
  const submit = (s: Omit<FinishedSession, 'tz' | 'today'>) => {
    const tz = deviceTz()
    const f: FinishedSession = { ...s, tz, today: scoring.localDay(new Date(), tz) }
    setFinished(f)
    setPhase({ name: 'done' })
    if (guest) return
    log.mutate({ startedAt: f.startedAt, seconds: f.seconds, kind: f.kind, items: f.items, tz, ...(f.note ? { note: f.note } : {}) })
  }
  const finish = () => {
    watch.pause()
    cam.close()
    const seconds = Math.min(6 * 3600, Math.round(watch.exact() / 1000))
    // Every drill planned can be rated, so stopping a circuit early still asks how its drills felt.
    // A share's drills aren't yours: the time counts, but they're not listed or rated.
    if (plan.fromShare) return submit({ kind: plan.kind, seconds, items: [], startedAt, toRate: [] })
    submit({ kind: plan.kind, seconds, items: [...new Set(done.current)].slice(0, 100), startedAt, toRate: [...new Set(plan.steps.map((s) => s.itemId))] })
  }
  const goTo = (index: number) => {
    if (index >= plan.steps.length) return finish()
    setStepStart(watch.exact())
    setPhase({ name: 'play', index })
    watch.resume()
  }
  const endStep = (index: number) => {
    done.current.push(plan.steps[index].itemId)
    goTo(index + 1)
  }
  /** Back to the drill before, from its start. */
  const prevStep = (index: number) => goTo(Math.max(0, index - 1))
  /** Stopping partway: the drill you were on counts (and can be rated) once you've spent a second on it. */
  const stop = (index?: number) => {
    if (watch.exact() < 1000) return goBack()
    if (index !== undefined && watch.exact() - stepStart >= 1000) done.current.push(plan.steps[index].itemId)
    finish()
  }

  if (phase.name === 'done' && finished && guest && plan.fromShare) {
    return <GuestDone seconds={finished.seconds} share={plan.fromShare} title={plan.title} takes={cam.takes} />
  }
  if (phase.name === 'done' && finished) {
    const retry = () => log.mutate({ startedAt: finished.startedAt, seconds: finished.seconds, kind: finished.kind, items: finished.items, tz: finished.tz, ...(finished.note ? { note: finished.note } : {}) })
    return <SessionDone session={finished} result={log.data} failed={log.isError} onRetry={retry} takes={cam.takes} fromShare={plan.fromShare?.id} />
  }

  // Logging practice you already did: what you worked on, and for how long.
  if (phase.name === 'log' || phase.name === 'done') {
    return (
      <LogForm
        initialMinutes={minutes}
        back={goBack}
        onLog={({ minutes, items, note }) => submit({ kind: 'log', seconds: minutes * 60, items, note, startedAt: new Date(Date.now() - minutes * 60_000).toISOString() })}
      />
    )
  }

  const step = plan.steps[phase.index]

  const left = step.seconds - (watch.elapsed - stepStart) / 1000
  return (
    <PlayStep
      key={phase.index}
      step={step}
      next={plan.steps[phase.index + 1]}
      steps={plan.steps.length}
      at={phase.index}
      left={left}
      cam={cam}
      running={watch.running}
      onPause={watch.running ? watch.pause : watch.resume}
      onDone={() => endStep(phase.index)}
      onPrev={phase.index > 0 ? () => prevStep(phase.index) : undefined}
      onStop={() => stop(phase.index)}
    />
  )
}

function PlayerFrame({ steps, at, label, onStop, stopLabel = 'Back', children }: {
  steps: number; at: number; label: string; onStop?: () => void; stopLabel?: string; children: ReactNode
}) {
  return (
    <main className="screen player" data-testid="screen-train-play">
      <div className="row player-head">
        {onStop ? (
          <button type="button" className="back" aria-label={stopLabel} onClick={onStop}>
            <Icon name="back" size={20} />
          </button>
        ) : (
          <span className="icon-btn" aria-hidden="true" />
        )}
        <div className="progress grow" role="progressbar" aria-label={label} aria-valuemin={1} aria-valuemax={steps} aria-valuenow={at + 1}>
          {Array.from({ length: steps }, (_, i) => <span key={i} className={i <= at ? 'is-on' : undefined} />)}
        </div>
        <span className="muted progress-text">{at + 1} of {steps}</span>
      </div>
      {children}
    </main>
  )
}

function useOwnerName(owner: { kind: 'user' | 'event'; id: string } | undefined) {
  const u = useUser(owner?.kind === 'user' ? owner.id : '')
  const e = useEvent(owner?.kind === 'event' ? owner.id : '')
  return owner?.kind === 'user' ? u.data?.displayName : e.data?.name
}

function PlayStep({ step, next, steps, at, left, cam, running, onPause, onDone, onPrev, onStop }: {
  step: PlanStep; next?: PlanStep; steps: number; at: number; left: number; cam: RunCamera; running: boolean
  onPause: () => void; onDone: () => void; onPrev?: () => void; onStop: () => void
}) {
  const fetched = useItem(step.item ? '' : step.itemId)
  const item = step.item ?? fetched.data ?? undefined
  const owner = useOwnerName(item?.owner)
  const video = videoOf(item)
  const timeUp = left <= 0

  // A take still recording when the drill ends is kept, under this drill.
  const { stop: stopTake } = cam
  useEffect(() => () => stopTake(), [stopTake])

  // When the time is up, move on by itself: the next step, or session done.
  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onDoneRef.current = onDone
  })
  useEffect(() => {
    if (timeUp) onDoneRef.current()
  }, [timeUp])

  return (
    <PlayerFrame steps={steps} at={at} label="Practice progress" onStop={onStop}>
      <h1 className="sr-only">Drill in progress: {item?.title ?? 'loading'}</h1>
      <p className="muted player-where" data-testid="player-where">
        Drill {at + 1} of {steps}{step.circuit ? <> · <b>{step.circuit}</b></> : null}
      </p>
      <div className="row timer-row">
        <span className="timer" data-testid="drill-timer" role="timer" aria-label={`${clock(left)} left`}>{clock(left)}</span>
        <span className="muted">left of {lengthLabel(step.seconds)}</span>
      </div>
      {/* The drill's video is the drill; without one, the camera films your run. */}
      {video ? <DrillVideoView video={video} title={item?.title ?? 'Drill'} /> : <CameraStage cam={cam} step={at} title={item?.title ?? 'Drill'} />}
      <section className="card stack content-card" style={{ gap: 6 }} data-testid="current-drill">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2 className="drill-title">{item?.title ?? (fetched.isPending ? 'Loading…' : 'Something you saved')}</h2>
          {owner && <span className="owner-name">{owner}</span>}
        </div>
        {item?.text && <p className="content-text">{item.text}</p>}
        {fetched.data === null && !step.item && <p className="muted">This step isn’t available to you any more. Skip it whenever you like.</p>}
      </section>
      {next && <UpNext step={next} />}
      <div className="grow" />
      <div className="row player-actions">
        <button type="button" className="btn player-prev" onClick={onPrev} disabled={!onPrev} aria-label="Previous drill">‹</button>
        <button type="button" className="btn grow" onClick={onPause} aria-pressed={!running}>{running ? 'Pause' : 'Resume'}</button>
        <button type="button" className="btn btn-primary grow-2" onClick={onDone} data-testid="player-next">{next ? 'Next drill ›' : 'Finish'}</button>
      </div>
    </PlayerFrame>
  )
}

/** What comes after this drill, so you can get ready for it. */
function UpNext({ step }: { step: PlanStep }) {
  const fetched = useItem(step.item ? '' : step.itemId)
  const title = (step.item ?? fetched.data)?.title ?? '…'
  return (
    <p className="row up-next" data-testid="up-next">
      <span className="muted">Up next</span>
      <b className="grow step-title">{title}</b>
      <span className="muted">{lengthLabel(step.seconds)}</span>
    </p>
  )
}

/** Done with a shared drill or collection, signed out: how long, and an account to keep going. */
function GuestDone({ seconds, share, title, takes }: { seconds: number; share: { id: string; handle: string }; title: string; takes: Take[] }) {
  const from = /^[a-z0-9_]{3,20}$/.test(share.handle) ? `&from=${encodeURIComponent(share.handle)}` : ''
  return (
    <main className="screen session-done" data-testid="screen-session-done">
      <span className="eyebrow">NICE WORK</span>
      <h1 className="done-title">You practiced {title} for {lengthLabel(Math.max(1, seconds))}.</h1>
      {takes.length > 0 && (
        <section className="card stack" style={{ gap: 8 }} aria-labelledby="takes-head" data-testid="done-takes">
          <h2 id="takes-head" className="rate-head">Your videos</h2>
          <TakeList takes={takes} withTitles />
          <small className="muted">They’re only on this phone. Save the ones you want to keep before you leave.</small>
        </section>
      )}
      <div className="card stack" style={{ gap: 8 }} data-testid="guest-join">
        <b>Keep this going</b>
        <span className="muted">Make a free account to save it, count your practice days, and rate how each drill feels.</span>
        <Link to={`/start?shared=${encodeURIComponent(share.id)}${from}&via=link`} className="btn btn-primary btn-block" data-testid="guest-signup">Make my account</Link>
        <Link to={`/shared/${encodeURIComponent(share.id)}`} className="btn btn-block">Back to the link</Link>
      </div>
    </main>
  )
}
