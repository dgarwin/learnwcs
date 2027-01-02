import { ScreenHead } from '../../ui/ScreenHead.tsx'
import { useGoBack } from '../../ui/back.ts'
import { Confirm } from '../../ui/Confirm.tsx'
import { quickDrillId, QUICK_TITLE, scoring, SPECIAL_TAGS, type CircuitDoc, type SessionDoc, type WithId } from '@8bit/shared'
import { useQueryClient } from '@tanstack/react-query'
import { useDataClient } from '../../data/context.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { keys, useCircuit, useCircuitsById, useEvent, useItem, useLogSession, useMe, useShared, useSmartSkip, useUser } from '../../data/hooks.ts'
import { DrillVideoView, videoOf } from '../../media/index.ts'
import { Icon } from '../../ui/icons.tsx'
import { Status } from '../../ui/Screen.tsx'
import { CameraNote, InfoPanel, PlayerScreen, SpotifyButton, StartButton, TakeList } from './CameraStage.tsx'
import { unsavedTakes, useRunCamera, type RunCamera, type Take } from './camera.ts'
import { LogForm } from './LogForm.tsx'
import { SessionDone, type FinishedSession } from './SessionDone.tsx'
import {
  circuitPlan, sharedPlan, decodeMix, deviceTz, itemPlan, logPlan, mixPlan, quickPlan, type Plan, type PlanStep, type PracticePick,
} from './plan.ts'
import { plural } from '../ranks/progress.ts'
import { tutorialGlow } from './tutorial.ts'
import './training.css'

/**
 * /train/play: S16 (drill in progress) and S18 (session done) as one flow.
 * What to play comes from the query: `?mix=` (what you chose on Practice,
 * plan.ts encodeMix), `?circuit=<id>`, `?item=<id>`, `?quick=1&objective=…`
 * (Quick practice: a drill that's just an objective), or `?mode=log` to
 * log practice you already did. Logging is the same screen and the same
 * session as doing it here: you pick what you did.
 */
export function DrillPlay() {
  // Every visit a new practice (its own start, so its own notes), even from the same screen.
  return <DrillPlayFor key={useLocation().key} />
}

function DrillPlayFor() {
  const [params] = useSearchParams()
  const circuitId = params.get('circuit')
  const itemId = params.get('item')
  const sharedId = params.get('shared')
  const mix = decodeMix(params.get('mix'))
  if (sharedId) return <SharedSource id={sharedId} />
  if (params.get('quick')) return <Session plan={quickPlan(params.get('objective') ?? '')} />
  if (mix.length > 0) return <MixSource picks={mix} />
  if (circuitId) return <CircuitSource id={circuitId} />
  if (itemId) return <ItemSource id={itemId} />
  return <Session plan={logPlan()} />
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
  return <Session plan={plan} />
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
  return <Session plan={circuitPlan(c.data)} />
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
  return <Session plan={sharedPlan(id, s.data)} />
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
  return <Session plan={itemPlan(it.data)} />
}

/** A plain full-screen frame with one h1, for loading and empty states. */
function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="screen" data-testid="screen-train-play">
      <ScreenHead title={title} back="/train" />
      {children}
    </main>
  )
}

/** A Quick practice goal is kept on the session, whose note is at most 140 characters. */
const QUICK_GOAL_MAX = 140

type Phase = { name: 'music' } | { name: 'play'; index: number } | { name: 'log' } | { name: 'done' } | { name: 'saving' }

/** What's saved: the session as the rules take it. */
const sessionOf = (f: FinishedSession): SessionDoc => ({
  startedAt: f.startedAt, seconds: f.seconds, kind: f.kind, items: f.items, tz: f.tz,
  ...(f.note ? { note: f.note } : {}), ...(f.circuits?.length ? { circuits: f.circuits } : {}),
  ...(f.tags?.length ? { tags: f.tags } : {}),
})

function Session({ plan: initial }: { plan: Plan }) {
  const goBack = useGoBack('/train')
  const log = useLogSession()
  const me = useMe()
  // Someone else's share, played signed out: nothing to save it to.
  const guest = !!initial.fromShare && !me.data
  // Not shown anywhere: a day counts once you've done a drill, however long it took.
  const [began] = useState(() => Date.now())
  // Taken once: the session must not move under you if the library changes meanwhile.
  const [plan] = useState(initial)
  const [phase, setPhase] = useState<Phase>(plan.kind === 'log' ? { name: 'log' } : plan.song ? { name: 'music' } : { name: 'play', index: 0 })
  const [startedAt] = useState(() => new Date().toISOString())
  /** The steps you did (not skipped), by their place in the plan. */
  const done = useRef(new Set<number>())
  const [finished, setFinished] = useState<FinishedSession | null>(null)
  const cam = useRunCamera()
  // Quick practice: the objective, typed (or changed) in the player.
  const [objective, setObjective] = useState(initial.quick?.objective ?? '')
  // …and the key tags you're working on.
  const [quickTags, setQuickTags] = useState<string[]>([])
  const client = useDataClient()
  const qc = useQueryClient()

  /**
   * Quick practice is your one Quick practice drill (shared quick.ts): made or
   * updated now (its tags gather every key tag you've chosen), your goal saved
   * on the session (so a note you write after doesn't replace it), then rated
   * like any drill. If that fails, the
   * practice still counts.
   */
  const finishQuick = async (seconds: number) => {
    const uid = me.data?.id
    if (!uid) return goBack()
    setPhase({ name: 'saving' })
    const id = quickDrillId(uid)
    const tags = SPECIAL_TAGS.filter((t) => quickTags.includes(t))
    const goal = objective.trim().slice(0, QUICK_GOAL_MAX)
    try {
      const prev = await client.item(id)
      const all = [...new Set([...(prev?.tags ?? []), ...tags])].slice(0, 10)
      const saved = await client.saveItem({ type: 'drill', title: QUICK_TITLE, tags: all, inStudio: false, visibility: 'private' }, id)
      qc.setQueryData(keys.item(id), saved)
    } catch {
      // Logged all the same, below.
    }
    submit({ kind: 'item', seconds, items: [id], startedAt, toRate: [id], done: 1, ...(tags.length ? { tags } : {}), ...(goal ? { note: goal } : {}) })
  }

  /** Saves the session (users/{uid}/sessions/{id}) and shows S18. */
  const submit = (s: Omit<FinishedSession, 'tz' | 'today'>) => {
    const tz = deviceTz()
    const f: FinishedSession = { ...s, tz, today: scoring.localDay(new Date(), tz) }
    setFinished(f)
    setPhase({ name: 'done' })
    if (guest) return
    log.mutate(sessionOf(f))
  }
  const finish = () => {
    cam.close()
    const seconds = Math.min(6 * 3600, Math.max(1, Math.round((Date.now() - began) / 1000)))
    // Only what you did: a skipped drill isn't logged, counted or rated.
    const did = [...done.current].sort((a, b) => a - b).map((i) => plan.steps[i])
    // Skipped everything: there's nothing to log.
    if (!did.length) return goBack()
    const n = did.length
    // Quick practice: your Quick practice drill, rated like the rest.
    if (plan.quick) return void finishQuick(seconds)
    // A share's drills aren't yours: the day counts, but they're not listed or rated.
    if (plan.fromShare) return submit({ kind: plan.kind, seconds, items: [], startedAt, toRate: [], done: n })
    const items = [...new Set(did.map((s) => s.itemId))].slice(0, 100)
    const circuits = [...new Set(did.flatMap((s) => (s.circuitId ? [s.circuitId] : [])))].slice(0, 20)
    submit({ kind: plan.kind, seconds, items, startedAt, toRate: items, done: n, ...(circuits.length ? { circuits } : {}) })
  }
  const goTo = (index: number) => {
    if (index >= plan.steps.length) return finish()
    setPhase({ name: 'play', index })
  }
  const endStep = (index: number) => {
    done.current.add(index)
    goTo(index + 1)
  }
  // Smart training (?smart=<pickId>): a skip is kept, so that drill is given less.
  const [params] = useSearchParams()
  const smartPick = params.get('smart')
  const smartSkip = useSmartSkip()
  /** Not this one: on to the next, and it isn't logged. */
  const skipStep = (index: number) => {
    done.current.delete(index)
    const skipped = plan.steps[index]?.itemId
    if (smartPick && skipped && !guest) smartSkip.mutate({ id: skipped, pickId: smartPick })
    goTo(index + 1)
  }
  /** Back to the drill before, from its start. */
  const prevStep = (index: number) => goTo(Math.max(0, index - 1))
  const [ask, setAsk] = useState<'back' | 'skip' | null>(null)
  /** Leaving partway (Back, after Are you sure?): nothing is logged, and a take still running isn't saved. */
  const leave = () => {
    cam.discard()
    goBack()
  }

  if (phase.name === 'saving') return <main className="screen" data-testid="screen-quick-saving"><Status loading /></main>
  if (phase.name === 'done' && finished && guest && plan.fromShare) {
    return <GuestDone drills={finished.done ?? 1} share={plan.fromShare} title={plan.title} takes={cam.takes} />
  }
  if (phase.name === 'done' && finished) {
    const retry = () => log.mutate(sessionOf(finished))
    return <SessionDone session={finished} result={log.data} failed={log.isError} onRetry={retry} takes={cam.takes} fromShare={plan.fromShare?.id} />
  }

  // Logging practice you already did: what you worked on, and for how long.
  if (phase.name === 'log' || phase.name === 'done') {
    return (
      <LogForm
        back={goBack}
        // Time isn't asked for any more; a logged session still needs some to count its day.
        onLog={({ items, note }) => submit({ kind: 'log', seconds: 60 * Math.max(1, items.length), items, note, done: Math.max(1, items.length), startedAt: new Date().toISOString() })}
      />
    )
  }

  // A collection with a song: the song first, then Continue to its drills.
  if (phase.name === 'music' && plan.song) {
    return (
      <PlayerFrame steps={plan.steps.length} at={-1} label="Practice progress" onStop={goBack}>
        <section className="card stack player-music" style={{ gap: 12 }} data-testid="collection-music">
          <h1 className="h2">{plan.title}</h1>
          <p className="muted">Put the music on, then start.</p>
          <SpotifyButton song={plan.song} />
        </section>
        <div className="grow" />
        <button type="button" className="btn btn-primary btn-block" onClick={() => setPhase({ name: 'play', index: 0 })} data-testid="collection-continue">Continue</button>
      </PlayerFrame>
    )
  }

  const step = plan.steps[phase.name === 'play' ? phase.index : 0]
  if (phase.name !== 'play') return null
  return (
    <PlayStep
      key={phase.index}
      step={step}
      next={plan.steps[phase.index + 1]}
      steps={plan.steps.length}
      at={phase.index}
      cam={cam}
      objectiveField={plan.quick ? (
        <>
        <label className="field player-objective-field">
          <span className="label">Goal</span>
          <textarea
            className="input textarea"
            rows={3}
            maxLength={QUICK_GOAL_MAX}
            placeholder="What are you working on? Like keeping your frame through the anchor."
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            data-testid="player-objective-input"
          />
        </label>
        <div className="field player-tags-field" role="group" aria-labelledby="quick-tags-label">
          <span className="label" id="quick-tags-label">Working on</span>
          <div className="row player-tags">
            {SPECIAL_TAGS.map((t) => {
              const on = quickTags.includes(t)
              return (
                <button key={t} type="button" className="chip" aria-pressed={on} data-testid={`quick-tag-${t}`}
                  onClick={() => setQuickTags((now) => (on ? now.filter((x) => x !== t) : [...now, t]))}>
                  #{t}
                </button>
              )
            })}
          </div>
        </div>
        </>
      ) : undefined}
      onDone={() => endStep(phase.index)}
      // Quick practice is one drill: nothing to skip to.
      onSkip={plan.quick ? undefined : () => setAsk('skip')}
      onPrev={phase.index > 0 ? () => prevStep(phase.index) : undefined}
      onStop={() => setAsk('back')}
      asking={ask && (
        <Confirm
          title={ask === 'back' ? 'Are you sure you want to exit?' : 'Are you sure you want to skip?'}
          body="All unsaved progress will be lost."
          action={ask === 'back' ? 'Exit' : 'Skip'}
          onCancel={() => setAsk(null)}
          onConfirm={() => {
            setAsk(null)
            if (ask === 'back') leave()
            else skipStep(phase.index)
          }}
        />
      )}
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

function PlayStep({ step, next, steps, at, cam, objectiveField, onDone, onSkip, onPrev, onStop, asking }: {
  step: PlanStep; next?: PlanStep; steps: number; at: number; cam: RunCamera; objectiveField?: ReactNode
  onDone: () => void; onSkip?: () => void; onPrev?: () => void; onStop: () => void; asking?: ReactNode
}) {
  const fetched = useItem(step.item ? '' : step.itemId)
  const item = step.item ?? fetched.data ?? undefined
  const owner = useOwnerName(item?.owner) ?? item?.ownerName
  const video = videoOf(item)
  const title = item?.title ?? (fetched.isPending ? 'Loading…' : 'Something you saved')
  const [watching, setWatching] = useState<Take | null>(null)
  // Complete once you've started: before that, Start is the way in.
  const [started, setStarted] = useState(false)
  const glow = tutorialGlow(step.itemId)

  // The drill is over: a take ends with it, under this drill.
  const { endDrill } = cam
  useEffect(() => () => endDrill(), [endDrill])

  // The drill first; the screen only once you start the camera (or watch a take).
  const live = cam.phase !== 'off' || !!watching
  const last = !next
  // The camera on: only it (Rec, Delay and Stop on it) and the drill's video. Stop, and the rest is back.
  if (cam.phase !== 'off') {
    return (
      <PlayerFrame steps={steps} at={at} label="Practice progress" onStop={onStop}>
        <h1 className="sr-only">Drill in progress: {item?.title ?? 'loading'}</h1>
        <PlayerScreen cam={cam} watching={null} onBack={() => setWatching(null)} />
        {video && (
          <div className="player-demo" data-testid="player-demo">
            <DrillVideoView video={video} title={title} />
          </div>
        )}
        {asking}
      </PlayerFrame>
    )
  }
  return (
    <PlayerFrame steps={steps} at={at} label="Practice progress" onStop={onStop}>
      <h1 className="sr-only">Drill in progress: {item?.title ?? 'loading'}</h1>
      {live && <PlayerScreen cam={cam} watching={watching} onBack={() => setWatching(null)} />}
      <InfoPanel
        key={step.itemId}
        title={title}
        owner={owner}
        where={<>Drill {at + 1} of {steps}{step.circuit ? <> · <b>{step.circuit}</b></> : null}</>}
        objective={item?.objective}
        objectiveField={objectiveField}
        text={item?.text ?? (fetched.data === null && !step.item ? 'This drill isn’t available to you any more. Skip it whenever you like.' : undefined)}
        video={video}
        song={item?.song}
        takes={cam.takes.filter((t) => t.step === at)}
        onWatch={setWatching}
        compact={live}
      />
      {!live && next && <UpNext step={next} />}
      <div className="stack player-controls">
        <CameraNote cam={cam} />
        <div className="row player-actions">
          {/* Back to the drill before (only when there is one), Start, Skip, and Complete once started. */}
          {onPrev && <button type="button" className="btn player-prev" onClick={onPrev} aria-label="Previous drill">‹</button>}
          <StartButton cam={cam} step={at} title={title} glow={glow.camera && !started} onStart={() => setStarted(true)} />
          {onSkip && <button type="button" className="btn grow player-skip" onClick={onSkip} data-testid="player-skip" aria-label={last ? 'Skip, and finish' : 'Skip'}>Skip</button>}
          {started && <button type="button" className={`btn btn-primary grow-2 player-done${glow.done ? ' tutorial-glow' : ''}`} onClick={onDone} data-testid="player-next" aria-label={last ? 'Complete, and finish' : 'Complete'}>✓ Complete</button>}
        </div>
      </div>
      {asking}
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
    </p>
  )
}

/** Done with a shared drill or collection, signed out: how long, and an account to keep going. */
function GuestDone({ drills, share, title, takes }: { drills: number; share: { id: string; handle: string }; title: string; takes: Take[] }) {
  const from = /^[a-z0-9_]{3,20}$/.test(share.handle) ? `&from=${encodeURIComponent(share.handle)}` : ''
  return (
    <main className="screen session-done" data-testid="screen-session-done">
      <ScreenHead />
      <span className="eyebrow">NICE WORK</span>
      <h1 className="done-title">You did {plural(Math.max(1, drills), 'drill')} of {title}.</h1>
      {/* Only the ones not on the phone yet (a save cancelled or failed): the rest saved as they ended. */}
      {unsavedTakes(takes).length > 0 && (
        <section className="card stack" style={{ gap: 8 }} aria-labelledby="takes-head" data-testid="done-takes">
          <h2 id="takes-head" className="rate-head">Your videos</h2>
          <TakeList takes={unsavedTakes(takes)} withTitles />
        </section>
      )}
      <div className="card stack" style={{ gap: 8 }} data-testid="guest-join">
        <b>Keep this going</b>
        <span className="muted">Train WCS is a cutting edge West Coast Swing learning platform and it’s FREE. Make an account today!</span>
        <Link to={`/start?shared=${encodeURIComponent(share.id)}${from}&via=link`} className="btn btn-primary btn-block" data-testid="guest-signup">Make my account</Link>
        <Link to={`/shared/${encodeURIComponent(share.id)}`} className="btn btn-block">Back to the link</Link>
      </div>
    </main>
  )
}
