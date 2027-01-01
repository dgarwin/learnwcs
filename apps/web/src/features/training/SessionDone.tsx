import { TakeList } from './CameraStage.tsx'
import { ScreenHead } from '../../ui/ScreenHead.tsx'
import { unsavedTakes, type Take } from './camera.ts'
import { scoring, type DayDoc, type SessionKind } from '@8bit/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useAssess, useAssessments, useDrillNotes, useItemsById, useLibrary, useMe, useMyStats, useMySessions, useSetDrillNote } from '../../data/hooks.ts'
import { drillNotes } from '@8bit/shared'
import { Icon } from '../../pixel/icons.tsx'
import { drillsByDay } from '../ranks/progress.ts'
import { RateButtons } from '../library/AssessParts.tsx'
import { Studio } from '../../pixel/Studio.tsx'
import { SHARE_OUTCOME_TEXT, prefetchStudio, sharePicture, studioRequest } from '../../share/index.ts'
import { ShareAction } from '../../ui/ShareAction.tsx'
import { lastSevenDays } from './plan.ts'
import { TUTORIAL_DRILLS } from './tutorial.ts'
// ---- WS-ANALYTICS: feedback prompt mount ----
import { FeedbackPrompt } from '../feedback/FeedbackPrompt.tsx'
import { feedbackStore } from '../feedback/store.ts'
// ---- end WS-ANALYTICS ----
import './training.css'

export interface FinishedSession {
  kind: SessionKind
  seconds: number
  items: string[]
  startedAt: string
  tz: string
  /** Logged practice: what you worked on. */
  note?: string
  /** The local day it finished on, in `tz`. */
  today: string
  /** The drills to ask "How did it feel?" about: the ones you did (skipped ones aren't). Default: `items`. */
  toRate?: string[]
  /** The collections played, saved with the session for the log. */
  circuits?: string[]
  /** How many drills you went through this session (a shared link's aren't in `items`). */
  done?: number
  /** Quick practice: the key tags you chose. */
  tags?: string[]
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * S18. Session done: it counts, and here is your week in days and drills.
 * Nothing about streaks, nothing about moves: just that you showed up. Then
 * "How did it feel?": Easy, Just right or Hard for each drill you did, saved
 * as that drill's latest rating (shown on Practice and in the library).
 * The player saves the session (users/{uid}/sessions/{id}) as it shows this;
 * the jobs turn it into the day's credit, and `result` is that same sum, shown
 * straight away.
 */
export function SessionDone({ session, result, failed, onRetry, takes = [], fromShare }: {
  session: FinishedSession
  result?: { day: string; credit: DayDoc }
  failed: boolean
  onRetry: () => void
  /** What you filmed this session: saved to the phone as each take ended. */
  takes?: Take[]
  /** Played from a share link (its id): offer to keep it. */
  fromShare?: string
}) {
  const me = useMe()
  const stats = useMyStats()

  const days: Record<string, DayDoc> = { ...(stats.data?.days ?? {}) }
  if (result && (days[result.day]?.rawSeconds ?? 0) < result.credit.rawSeconds) days[result.day] = result.credit
  const week = lastSevenDays(days, session.today)
  const sessions = useMySessions()
  const byDay = drillsByDay(sessions.data ?? [])
  let weekDrills = 0
  for (let i = 0; i < 7; i++) weekDrills += byDay[scoring.addDays(session.today, -i)] ?? 0
  const these = session.done ?? new Set(session.items).size
  // The sessions list refreshes once this one is saved; until then it's still loading.
  const ready = !!result && !!stats.data && !!sessions.data && !sessions.isFetching
  // The tutorial: its last step is marking how each drill felt.
  const toRate = session.toRate ?? session.items
  // Only the first time: practicing the tutorial drill again later is ordinary practice.
  const tutorialBefore = !sessions.data || sessions.data.some((s) => s.startedAt !== session.startedAt && s.items.some((id) => TUTORIAL_DRILLS.has(id)))
  const tutorialIds = tutorialBefore ? [] : [...new Set(toRate.filter((id) => TUTORIAL_DRILLS.has(id)))]
  const assessments = useAssessments()
  const tutorialDone = tutorialIds.length > 0 && tutorialIds.every((id) => ratedAt(assessments.data?.[id], session.startedAt))
  // Every drill gets a difficulty, so each one in your log says how it went: Done waits for them.
  const rateList = useToRate(toRate)
  const unrated = failed ? 0 : rateList.drills.filter((d) => !ratedAt(assessments.data?.[d.id], session.startedAt)).length
  const uid = me.data?.id
  const fbStore = useMemo(() => (uid ? feedbackStore(uid) : null), [uid]) // WS-ANALYTICS
  const handle = me.data?.handle
  // Fetch the studio picture now, so the share sheet opens straight from the tap.
  useEffect(() => {
    if (handle) void prefetchStudio(handle)
  }, [handle])
  const share = async () => {
    if (!handle) return ''
    const what = these ? `${plural(these, 'drill')} of West Coast Swing` : 'West Coast Swing'
    return SHARE_OUTCOME_TEXT[await sharePicture(studioRequest(handle, `I just practiced ${what} on WCS Trainer. Come dance with me!`))]
  }

  return (
    <main className="screen session-done" data-testid="screen-session-done">
      <ScreenHead />
      <div className="stack" style={{ gap: 6 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="eyebrow">{these ? `NICE WORK · ${plural(these, 'DRILL', 'DRILLS')}` : 'NICE WORK'}</span>
          <ShareAction onShare={share} label="Share my practice" disabled={!handle} testid="done-share" />
        </div>
        <h1 className="done-title">That counts. Every day does.</h1>
      </div>
      <div className="done-studio">
        {/* Your own move, played over and over, as friends see it in your studio. No move yet: the plain dance pose. */}
        {me.data?.move ? (
          <Studio room={me.data.studio.room} look={me.data.sprite} move={me.data.move} aria-label="Your dancer, dancing in your studio" data-testid="done-studio" />
        ) : (
          <Studio room={me.data?.studio.room ?? 'den'} owner={{ look: me.data?.sprite, pose: 'dance' }} aria-label="Your dancer, dancing in your studio" data-testid="done-studio" />
        )}
        {me.data?.catchphrase && <div className="bubble done-bubble">{me.data.catchphrase}</div>}
      </div>
      <p className="muted">Friends who visit your studio see you dancing.</p>

      {failed ? (
        <div className="card stack" role="alert">
          <span>We couldn’t save this one just now.</span>
          <button type="button" className="btn" onClick={onRetry}>Try again</button>
        </div>
      ) : (
        <div className="done-stats" data-testid="done-stats" aria-busy={!ready}>
          <div className="card stat-tile">
            <b data-testid="done-days">{ready ? plural(week.days, 'day') : '…'}</b>
            <span className="muted">practiced in the last 7 days</span>
          </div>
          <div className="card stat-tile">
            <b data-testid="done-drills">{ready ? plural(weekDrills, 'drill') : '…'}</b>
            <span className="muted">in the last 7 days</span>
          </div>
        </div>
      )}
      {!failed && tutorialIds.length > 0 && (
        tutorialDone
          ? <p className="card tutorial-done" role="status" data-testid="tutorial-done"><b>Tutorial complete!</b> You know the key parts of a drill. Tap Done to start practicing.</p>
          : <b className="train-tutorial tutorial-text" data-testid="tutorial-rate-hint">Last step: mark how the drill felt and add practice notes.</b>
      )}
      {!failed && <RateDrills toRate={rateList} at={session.startedAt} glow={tutorialIds} />}
      {fromShare && (
        <div className="card stack" style={{ gap: 8 }} data-testid="done-keep-shared">
          <span>Want to do it again? Save it to your library and it shows up on Practice.</span>
          <Link to={`/shared/${encodeURIComponent(fromShare)}`} className="btn btn-block">Save it to my library</Link>
        </div>
      )}
      {/* Only the ones not on the phone yet (a save cancelled or failed): the rest saved as they ended. */}
      {unsavedTakes(takes).length > 0 && (
        <section className="card stack" style={{ gap: 8 }} aria-labelledby="takes-head" data-testid="done-takes">
          <h2 id="takes-head" className="rate-head">Your videos</h2>
          <TakeList takes={unsavedTakes(takes)} withTitles />
        </section>
      )}
      {/* ---- WS-ANALYTICS: one-question feedback, from the 3rd session ---- */}
      {fbStore && <FeedbackPrompt store={fbStore} sessionKey={session.startedAt} saved={!!result} />}

      <div className="grow" />
      <div className="row player-actions">
        {unrated > 0 ? (
          <button type="button" className="btn btn-primary grow" disabled data-testid="done-locked">
            {rateList.drills.length === 1 ? 'Rate the drill to finish' : unrated === rateList.drills.length ? 'Rate each drill to finish' : unrated === 1 ? 'Rate 1 more drill to finish' : `Rate ${unrated} more drills to finish`}
          </button>
        ) : (
          <Link to="/train" className={`btn btn-primary grow${tutorialDone ? ' tutorial-glow' : ''}`}>Done</Link>
        )}
      </div>
    </main>
  )
}

/**
 * "How did it feel?" for each drill in the session, once each, in the order
 * you did them (for a circuit or practice, every drill in it, even if you
 * stopped early). Names come from your library, which is already loaded;
 * only drills that aren't in it are fetched. Anything that isn't a drill (one
 * deleted since, or an old note) has nothing to rate; if none are, a line says so.
 */
/** The drills of a session that can be rated, with their names; `loading` until that's known. */
function useToRate(ids: readonly string[]): { drills: { id: string; title: string }[]; unique: string[]; loading: boolean } {
  const unique = [...new Set(ids)]
  const library = useLibrary()
  const known = new Map<string, string>()
  for (const e of library.data ?? []) if (e.item?.type === 'drill') known.set(e.item.id, e.item.title)
  // Until the library is in, wait for it rather than fetching each drill on its own.
  const missing = library.data ? unique.filter((id) => !known.has(id)) : []
  const items = useItemsById(missing)
  const fetched = new Map(items.flatMap((q) => (q.data && q.data.type === 'drill' ? [[q.data.id, q.data.title] as const] : [])))
  const drills = unique.flatMap((id) => {
    const title = known.get(id) ?? fetched.get(id)
    return title ? [{ id, title }] : []
  })
  return { drills, unique, loading: library.isPending || items.some((q) => q.isPending) }
}

function RateDrills({ toRate, at, glow }: { toRate: ReturnType<typeof useToRate>; at: string; glow: readonly string[] }) {
  const { drills, unique, loading } = toRate
  if (drills.length === 0) {
    // Nothing to ask about yet (still loading), or ever (logged practice).
    if (unique.length === 0 || loading) return null
    return (
      <p className="card muted" data-testid="rate-none">
        {unique.length === 1 ? 'This drill can’t be rated: it was deleted or isn’t a drill any more.' : 'These drills can’t be rated: they were deleted or aren’t drills any more.'}
      </p>
    )
  }
  return (
    <section className="card stack rate-card" aria-labelledby="rate-head" data-testid="rate-drills">
      <h2 id="rate-head" className="rate-head">How did it feel?</h2>
      <ul className="stack" style={{ gap: 10, listStyle: 'none', margin: 0, padding: 0 }}>
        {drills.map((d) => <RateOne key={d.id} id={d.id} title={d.title} at={at} glow={glow.includes(d.id)} />)}
      </ul>
    </section>
  )
}

type Assessed = NonNullable<ReturnType<typeof useAssessments>['data']>[string]

/** Rated in this session (not last time). */
function ratedAt(mine: Assessed | undefined, at: string) {
  return mine?.history?.find((h) => h.at === at)?.rating ?? (mine?.at === at ? mine.rating : undefined)
}

function RateOne({ id, title, at, glow = false }: { id: string; title: string; at: string; glow?: boolean }) {
  const rated = useAssessments()
  const assess = useAssess()
  const mine = rated.data?.[id]
  // Only this session's rating shows as chosen: an older one is last time's.
  // It's in the drill's history, which may hold a later session's on top
  // (a logged practice starts before a drill done minutes ago).
  const value = assess.isPending
    ? assess.variables?.rating
    : ratedAt(mine, at)
  return (
    <li className={glow && !value ? 'stack rate-glow tutorial-glow' : 'stack'} style={{ gap: 6 }} data-testid={`rate-${id}`}>
      <b className="rate-title">{title}</b>
      <div className="row rate-with-note">
        <RateButtons title={title} value={value} disabled={assess.isPending} onRate={(rating) => assess.mutate({ itemId: id, rating, at })} />
        <NoteToggle id={id} title={title} at={at} glow={glow} />
      </div>
      {assess.isError && <span className="muted" role="status">That didn’t save. Tap again.</span>}
    </li>
  )
}

const NOTE_WAIT = 800

/**
 * The pencil beside How did it feel?: opens two lines for details, saved as
 * you type (and when you leave the box) as this session's note on the drill.
 * Shown on the drill's page with its history.
 */
/** The pencil: a note on how it went. On the tutorial drill it glows until you've written one. */
function NoteToggle({ id, title, at, glow = false }: { id: string; title: string; at: string; glow?: boolean }) {
  const notes = useDrillNotes(id)
  const save = useSetDrillNote()
  const saved = drillNotes.noteAt(notes.data, at) ?? ''
  const [open, setOpen] = useState(false)
  const [text, setText] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const value = text ?? saved
  const flush = (next = value) => {
    clearTimeout(timer.current)
    if (next.trim() !== saved) save.mutate({ itemId: id, at, text: next })
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  const boxId = `note-${id}`
  return (
    <>
      <button
        type="button"
        className={`btn btn-icon note-pencil${saved ? ' has-note' : ''}${glow && !saved && !open ? ' tutorial-glow' : ''}`}
        aria-label={`Write a note about ${title}`}
        aria-expanded={open}
        aria-controls={open ? boxId : undefined}
        onClick={() => setOpen((o) => !o)}
        data-testid={`note-open-${id}`}
      >
        <Icon name="pencil" size={16} />
      </button>
      {open && (
        <textarea
          id={boxId}
          className="note-box"
          rows={2}
          maxLength={drillNotes.NOTE_MAX}
          placeholder="Details: what worked, what to fix next time"
          aria-label={`Notes on ${title}`}
          value={value}
          autoFocus
          onChange={(e) => {
            const next = e.target.value
            setText(next)
            clearTimeout(timer.current)
            timer.current = setTimeout(() => flush(next), NOTE_WAIT)
          }}
          onBlur={() => flush()}
          data-testid={`note-${id}`}
        />
      )}
      {save.isError && <span className="muted" role="status">That note didn’t save. Try again.</span>}
    </>
  )
}
