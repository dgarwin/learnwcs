import { scoring, type Rating } from '@8bit/shared'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useCircuit, useDueDrills, useEvent, useItem, useLogSession, useMe, useRateDrill, useUser } from '../../data/hooks.ts'
import { MediaPlayer, PracticeTrack } from '../../media/index.ts'
import { Sprite } from '../../pixel/Sprite.tsx'
import { Icon } from '../../ui/icons.tsx'
import { Status } from '../../ui/Screen.tsx'
import { BeatBadge } from './BeatBadge.tsx'
import { SessionDone, type FinishedSession } from './SessionDone.tsx'
import {
  circuitPlan, clock, deviceTz, itemPlan, lengthLabel, logPlan, parseBudget, ratingHints, smartPlan, type Budget, type Plan, type PlanStep,
} from './plan.ts'
import './training.css'

/** The practice track's starting tempo, and the silent beat's. */
const DRILL_BPM = 92

/**
 * /train/play: S16 (drill in progress), S17 (how did it feel?) and S18
 * (session done) as one flow. What to play comes from the query:
 * `?mode=smart&min=5` (the default), `?circuit=<id>`, `?item=<id>`, or
 * `?mode=log&min=5` to log practice you already did. Logging is the same
 * screen and the same session as doing it here: you just set the minutes.
 */
export function DrillPlay() {
  const [params] = useSearchParams()
  const budget = parseBudget(params.get('min'))
  const circuitId = params.get('circuit')
  const itemId = params.get('item')
  if (circuitId) return <CircuitSource id={circuitId} />
  if (itemId) return <ItemSource id={itemId} />
  if (params.get('mode') === 'log') return <Session plan={logPlan()} budget={budget} />
  return <SmartSource budget={budget} />
}

function SmartSource({ budget }: { budget: Budget }) {
  const due = useDueDrills(budget * 60)
  if (!due.data) return <Frame title="Smart drills"><Status loading={due.isPending} error={due.error} /></Frame>
  const plan = smartPlan(due.data, budget)
  if (plan.steps.length === 0) {
    return (
      <Frame title="Smart drills">
        <p className="muted">No drills in your library yet. Save one from any studio and it comes back here when it suits you.</p>
        <Link to="/library" className="btn btn-block">Open my library</Link>
        <Link to={`/train/play?mode=log&min=${budget}`} className="btn btn-block">Log practice instead</Link>
      </Frame>
    )
  }
  return <Session plan={plan} budget={budget} />
}

function CircuitSource({ id }: { id: string }) {
  const c = useCircuit(id)
  if (!c.data) {
    return (
      <Frame title="Circuit">
        <Status loading={c.isPending} error={c.error} />
        {c.data === null && <p className="muted">This circuit isn’t here any more.</p>}
      </Frame>
    )
  }
  return <Session plan={circuitPlan(c.data)} budget={1} />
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
  return <Session plan={itemPlan(it.data)} budget={1} />
}

/** A plain full-screen frame with one h1, for loading and empty states. */
function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="screen" data-testid="screen-train-play">
      <div className="screen-head">
        <Link to="/train" className="back" aria-label="Back to Train"><Icon name="back" size={20} /></Link>
        <h1 className="grow">{title}</h1>
      </div>
      {children}
    </main>
  )
}

type Phase = { name: 'play'; index: number } | { name: 'rate'; index: number } | { name: 'log' } | { name: 'done' }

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

function Session({ plan: initial, budget }: { plan: Plan; budget: Budget }) {
  const navigate = useNavigate()
  const me = useMe()
  const rateDrill = useRateDrill()
  const log = useLogSession()
  const watch = useStopwatch()
  // Taken once: rating a drill changes the queue, and the session must not move under you.
  const [plan] = useState(initial)
  const [phase, setPhase] = useState<Phase>(plan.kind === 'log' ? { name: 'log' } : { name: 'play', index: 0 })
  const [logMinutes, setLogMinutes] = useState<number>(budget)
  const [startedAt] = useState(() => new Date().toISOString())
  const [stepStart, setStepStart] = useState(0)
  const done = useRef<string[]>([])
  const [finished, setFinished] = useState<FinishedSession | null>(null)

  /** Saves the session (users/{uid}/sessions/{id}) and shows S18. */
  const submit = (s: Omit<FinishedSession, 'tz' | 'today'>) => {
    const tz = deviceTz()
    const f: FinishedSession = { ...s, tz, today: scoring.localDay(new Date(), tz) }
    setFinished(f)
    setPhase({ name: 'done' })
    log.mutate({ startedAt: f.startedAt, seconds: f.seconds, kind: f.kind, items: f.items, tz })
  }
  const finish = () => {
    watch.pause()
    const seconds = Math.min(6 * 3600, Math.round(watch.exact() / 1000))
    submit({ kind: plan.kind, seconds, items: [...new Set(done.current)].slice(0, 100), startedAt })
  }
  const goTo = (index: number) => {
    if (index >= plan.steps.length) return finish()
    setStepStart(watch.exact())
    setPhase({ name: 'play', index })
    watch.resume()
  }
  const endStep = (index: number) => {
    done.current.push(plan.steps[index].itemId)
    if (plan.rate) {
      watch.pause()
      setPhase({ name: 'rate', index })
    } else {
      goTo(index + 1)
    }
  }
  const rate = (index: number, rating: Rating) => {
    rateDrill.mutate({ itemId: plan.steps[index].itemId, rating })
    goTo(index + 1)
  }
  const stop = () => {
    if (watch.exact() >= 1000) finish()
    else navigate('/train')
  }

  if (phase.name === 'done' && finished) {
    const retry = () => log.mutate({ startedAt: finished.startedAt, seconds: finished.seconds, kind: finished.kind, items: finished.items, tz: finished.tz })
    return <SessionDone session={finished} result={log.data} failed={log.isError} onRetry={retry} />
  }

  // Logging practice you already did: the same frame and the same session, you just set the minutes.
  if (phase.name === 'log' || phase.name === 'done') {
    return (
      <PlayerFrame steps={1} at={0} label="Log practice" onStop={() => navigate('/train')} stopLabel="Back to Train">
        <h1 className="sr-only">Log practice</h1>
        <div className="row timer-row">
          <span className="timer" data-testid="log-minutes">{logMinutes}:00</span>
          <span className="muted">minutes you practised</span>
        </div>
        <div className="row log-stepper" role="group" aria-label="Minutes">
          <button type="button" className="btn grow" onClick={() => setLogMinutes((m) => Math.max(1, m - 1))}>−1 min</button>
          <button type="button" className="btn grow" onClick={() => setLogMinutes((m) => Math.min(120, m + 1))}>+1 min</button>
          <button type="button" className="btn grow" onClick={() => setLogMinutes((m) => Math.min(120, m + 5))}>+5 min</button>
        </div>
        <Stage look={me.data?.sprite} paused={false} />
        <p className="muted">Practice at a social, in the kitchen or in class counts the same as practice here.</p>
        <div className="grow" />
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => submit({ kind: 'log', seconds: logMinutes * 60, items: [], startedAt: new Date(Date.now() - logMinutes * 60_000).toISOString() })}
        >
          Log {logMinutes} {logMinutes === 1 ? 'minute' : 'minutes'}
        </button>
      </PlayerFrame>
    )
  }

  const step = plan.steps[phase.index]
  if (phase.name === 'rate') {
    return (
      <RateStep
        step={step}
        steps={plan.steps.length}
        at={phase.index}
        look={me.data?.sprite}
        onRate={(r) => rate(phase.index, r)}
        onEnough={finish}
      />
    )
  }

  const left = step.seconds - (watch.elapsed - stepStart) / 1000
  return (
    <PlayStep
      key={phase.index}
      step={step}
      steps={plan.steps.length}
      at={phase.index}
      left={left}
      look={me.data?.sprite}
      running={watch.running}
      onPause={watch.running ? watch.pause : watch.resume}
      onDone={() => endStep(phase.index)}
      onStop={stop}
    />
  )
}

function PlayerFrame({ steps, at, label, onStop, stopLabel = 'Stop', children }: {
  steps: number; at: number; label: string; onStop?: () => void; stopLabel?: string; children: ReactNode
}) {
  return (
    <main className="screen player" data-testid="screen-train-play">
      <div className="row player-head">
        {onStop ? (
          <button type="button" className="icon-btn" aria-label={stopLabel} onClick={onStop}>
            <svg width="18" height="18" viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden="true">
              <path d="M0 0h2v2H0zM2 2h2v2H2zM4 4h1v1H4zM5 5h2v2H5zM7 7h2v2H7zM7 0h2v2H7zM5 2h2v2H5zM2 5h2v2H2zM0 7h2v2H0z" fill="currentColor" />
            </svg>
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

function Stage({ look, paused }: { look?: Parameters<typeof Sprite>[0]['look']; paused: boolean }) {
  return (
    <div className="drill-stage pixelated" data-testid="drill-stage">
      <div className="drill-floor" />
      <BeatBadge bpm={DRILL_BPM} paused={paused} />
      <div className="drill-sprite"><Sprite look={look} pose={paused ? 'stand' : 'dance'} size={4} /></div>
    </div>
  )
}

function useOwnerName(owner: { kind: 'user' | 'event'; id: string } | undefined) {
  const u = useUser(owner?.kind === 'user' ? owner.id : '')
  const e = useEvent(owner?.kind === 'event' ? owner.id : '')
  return owner?.kind === 'user' ? u.data?.displayName : e.data?.name
}

function PlayStep({ step, steps, at, left, look, running, onPause, onDone, onStop }: {
  step: PlanStep; steps: number; at: number; left: number; look?: Parameters<typeof Sprite>[0]['look']; running: boolean
  onPause: () => void; onDone: () => void; onStop: () => void
}) {
  const fetched = useItem(step.item ? '' : step.itemId)
  const item = step.item ?? fetched.data ?? undefined
  const owner = useOwnerName(item?.owner)
  const timeUp = left <= 0

  // When the time is up, move on by itself: the next step, or "how did it feel?".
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
      <div className="row timer-row">
        <span className="timer" data-testid="drill-timer" role="timer" aria-label={`${clock(left)} left`}>{clock(left)}</span>
        <span className="muted">left of {lengthLabel(step.seconds)}</span>
      </div>
      <Stage look={look} paused={!running} />
      <section className="card stack content-card" style={{ gap: 6 }} data-testid="current-drill">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2 className="drill-title">{item?.title ?? (fetched.isPending ? 'Loading…' : 'Something you saved')}</h2>
          {owner && <span className="owner-name">{owner}</span>}
        </div>
        {item && (item.type === 'drill' || item.type === 'note' || !item.url)
          ? item.text && <p className="content-text">{item.text}</p>
          : item && <MediaPlayer item={item} />}
        {fetched.data === null && !step.item && <p className="muted">This step isn’t available to you any more. Skip it whenever you like.</p>}
      </section>
      <PracticeTrack bpm={DRILL_BPM} />
      <div className="grow" />
      <div className="row player-actions">
        <button type="button" className="btn grow" onClick={onPause} aria-pressed={!running}>{running ? 'Pause' : 'Resume'}</button>
        <button type="button" className="btn btn-primary grow-2" onClick={onDone}>Done with this one</button>
      </div>
    </PlayerFrame>
  )
}

function RateStep({ step, steps, at, look, onRate, onEnough }: {
  step: PlanStep; steps: number; at: number; look?: Parameters<typeof Sprite>[0]['look']
  onRate: (r: Rating) => void; onEnough: () => void
}) {
  const [now] = useState(() => new Date())
  const hints = ratingHints(step.state, now)
  const title = step.item?.title
  const choices: [Rating, string][] = [['hard', 'Hard'], ['right', 'Just right'], ['easy', 'Easy']]
  return (
    <PlayerFrame steps={steps} at={at} label="Practice progress">
      <div className="rate-sprite pixelated"><Sprite look={look} size={4} /></div>
      <div className="stack" style={{ gap: 6, textAlign: 'center' }}>
        <h1 className="rate-title">{title ? <>How did “{title}” feel?</> : 'How did that feel?'}</h1>
        <p className="muted">Your answer decides when it comes back.</p>
      </div>
      <div className="stack" style={{ gap: 10 }} data-testid="rate-choices">
        {choices.map(([r, label]) => (
          <button key={r} type="button" className={`rate-btn rate-${r}`} onClick={() => onRate(r)}>
            <b>{label}</b>
            <span className="muted">{hints[r]}</span>
          </button>
        ))}
      </div>
      <div className="grow" />
      <button type="button" className="link-btn" onClick={onEnough}>That’s enough for today</button>
    </PlayerFrame>
  )
}
