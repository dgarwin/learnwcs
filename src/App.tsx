import { useMemo, useState } from 'react'
import { FINALE, STAGES, WEEKS } from './content/curriculum'
import { buildStage } from './content/lesson'
import type { Role } from './content/types'
import { HomeIcon, Runner, Stars } from './screens/Runner'
import { Ribbon } from './components/Ribbon'
import { stageKey, useProgress, useStore, type Place } from './state/store'
import logo from './assets/boogie-logo.jpg'
import dancing from './assets/boogie-dance.gif'

type View = Place

// What a week holds: the seven stages, then the social dance run-through.
const PATH = [...STAGES, FINALE]
const FINALE_I = STAGES.length

const ROLES: { id: Role; label: string; blurb: string }[] = [
  { id: 'leader', label: 'Leader', blurb: 'You suggest where the two of you go.' },
  { id: 'follower', label: 'Follower', blurb: 'You carry the movement through.' },
]

export default function App() {
  const store = useStore()
  const progress = useProgress()
  // Where you are is part of saved progress, so a refresh brings you back here.
  const view: View = progress.place
  const setView = (v: View) => store.setPlace(v)
  const home = () => setView({ name: 'learn' })

  // The activity before (week, stage): the previous stage, or last week's run-through.
  const prevOf = (week: number, stage: number) => (stage > 0 ? { week, stage: stage - 1 } : week > 1 ? { week: week - 1, stage: FINALE_I } : null)

  if (view.name === 'lesson' && progress.role) {
    const prev = prevOf(view.week, view.stage)
    return (
      <Lesson
        key={`${view.week}-${view.stage}`}
        week={view.week}
        stage={view.stage}
        startAt={view.step}
        onStep={(step) => setView({ name: 'lesson', week: view.week, stage: view.stage, step })}
        onExit={home}
        onBack={prev ? () => setView({ name: 'lesson', ...prev, step: -1 }) : () => setView({ name: 'week', week: view.week })}
        onFinish={(score) => setView({ name: 'done', week: view.week, stage: view.stage, score })}
      />
    )
  }

  if (view.name === 'done') {
    // Stages of this week not done yet: the run-through only completes the week once they are.
    const left = PATH.map((s, i) => ({ s, i })).filter(({ s }) => progress.stages[stageKey(view.week, s.id)] === undefined)
    const finale = view.stage === FINALE_I && left.length === 0
    const gap = view.stage === FINALE_I && left.length > 0 ? left[0] : null
    const nextWeek = finale ? view.week + 1 : view.week
    const hasNext = gap ? true : finale ? nextWeek <= WEEKS.length : true
    return (
      <div className="runner">
        <header className="runner-top">
          <button className="icon-btn" onClick={home} aria-label="Home: back to the path" title="Home">
            <HomeIcon />
          </button>
          <button className="icon-btn" onClick={() => setView({ name: 'lesson', week: view.week, stage: view.stage, step: -1 })} aria-label={`Back to ${PATH[view.stage].name}`}>
            ←
          </button>
        </header>
        <main className="runner-body">
          <div className="step finish">
            <p className="eyebrow">{view.stage === FINALE_I ? `Week ${view.week} of ${WEEKS.length}` : `Week ${view.week} · stage ${view.stage + 1} of ${STAGES.length}`}</p>
            <h2>{finale ? `Week ${view.week} complete` : gap ? 'Social dance done' : `${PATH[view.stage].name} done`}</h2>
            <Stars score={view.score} />
            {finale && <p className="lede">You can now {WEEKS[view.week - 1].wcsObjective.replace(/^./, (c) => c.toLowerCase())}</p>}
            {view.stage === FINALE_I - 1 && <p className="lede">All seven stages done. One thing left this week: put them together in a social dance.</p>}
            {gap && (
              <p className="lede">
                To finish week {view.week}, you still have {left.length === 1 ? 'one stage' : `${left.length} stages`} to do: {left.map((x) => x.s.name).join(', ')}.
              </p>
            )}
            <div className="step-foot stack">
              {hasNext && (
                <button className="btn primary" onClick={() => setView({ name: 'lesson', week: nextWeek, stage: gap ? gap.i : finale ? 0 : view.stage + 1, step: 0 })}>
                  {gap ? `Next: ${gap.s.name}` : finale ? `Start week ${nextWeek}` : `Next: ${PATH[view.stage + 1].name}`}
                </button>
              )}
              <button className="btn" onClick={() => setView({ name: 'week', week: view.week })}>
                Back to week {view.week}
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  const open = (week: number, stage: number) => setView({ name: 'lesson', week, stage, step: 0 })

  if (view.name === 'week' && progress.role) {
    return (
      <div className="shell">
        <header className="runner-top">
          <button className="icon-btn" onClick={home} aria-label="Home: all weeks" title="Home">
            <HomeIcon />
          </button>
        </header>
        <main className="page" key={`week-${view.week}`}>
          <WeekPage n={view.week} open={open} />
        </main>
      </div>
    )
  }

  // Home: pick a role, and the four weeks appear below.
  return (
    <div className="welcome" key="home">
      <Welcome
        role={progress.role}
        onPick={(r) => {
          const first = !progress.role
          store.setRole(r)
          if (first) setTimeout(() => document.getElementById('weeks')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
        }}
      />
      {progress.role && (
        <div id="weeks" className="weeks">
          <Learn open={open} openWeek={(week) => setView({ name: 'week', week })} />
        </div>
      )}
    </div>
  )
}

function Welcome({ role, onPick }: { role: Role | null; onPick: (r: Role) => void }) {
  return (
    <>
      <div className="brand">
        {/* The dancers shift pose every two seconds; people who ask for less motion get the still logo. */}
        <picture>
          <source srcSet={logo} media="(prefers-reduced-motion: reduce)" />
          <img src={dancing} alt="Boogie: two dancers outlined in white neon" width="96" height="96" />
        </picture>
        <span className="wordmark big">Boogie Buddy</span>
      </div>
      <h1>Learn West Coast Swing!</h1>
      <Ribbon count={0} live={false} />
      <p className="lede">Learn West Coast Swing in 4 Weeks, no experience necessary!</p>
      <p className="credit">
        Vibe Coded by{' '}
        <a href="https://makeuhot.dance/" target="_blank" rel="noopener">
          David Garwin
        </a>
      </p>
      <h2>Who are you on the floor?</h2>
      <div className="role-cards">
        {ROLES.map((r) => (
          <button key={r.id} className={`role-card ${r.id} ${role === r.id ? 'on' : ''}`} aria-pressed={role === r.id} onClick={() => onPick(r.id)}>
            <b>{r.label}</b>
            <span>{r.blurb}</span>
          </button>
        ))}
      </div>
      <p className="muted small">Anyone can dance either role. Tap the other one to switch at any time.</p>
    </>
  )
}

function Lesson({ week, stage, startAt, onStep, onExit, onBack, onFinish }: { week: number; stage: number; startAt: number; onStep: (step: number) => void; onExit: () => void; onBack?: () => void; onFinish: (score: number) => void }) {
  const store = useStore()
  const { role, bpm } = useProgress()
  const w = WEEKS[week - 1]
  const s = PATH[stage]
  // Built once per visit so shuffled questions do not change mid-lesson.
  const steps = useMemo(() => buildStage(w, stage, role ?? 'leader'), [w, stage, role])
  return (
    <Runner
      key={`${week}-${stage}`}
      title={`Week ${week} · ${s.name}`}
      steps={steps}
      bpm={bpm}
      onExit={onExit}
      onBack={onBack}
      startAt={startAt}
      onStep={onStep}
      onWords={(words) => store.addWords(words.map((word) => ({ week, stage: s.name, word })))}
      onFinish={(score) => {
        store.completeStage(stageKey(week, s.id), score)
        onFinish(score)
      }}
    />
  )
}

/** Erases saved progress. Asks for a second tap instead of a dialog. */
function StartOver() {
  const store = useStore()
  const [sure, setSure] = useState(false)
  return (
    <div className="note">
      <p className="muted small">Your progress is saved on this phone, in this browser. Every stage is open, in any order.</p>
      <button className={`btn ghost small ${sure ? 'danger' : ''}`} onClick={() => (sure ? store.reset() : setSure(true))} onBlur={() => setSure(false)}>
        {sure ? 'Tap again to erase everything and start over' : 'Start over'}
      </button>
    </div>
  )
}

// The first stage of every week that is not done yet, in order.
function useNext() {
  const { stages } = useProgress()
  const flat = WEEKS.flatMap((w) => PATH.map((s, i) => ({ w, s, i })))
  const next = flat.find((x) => stages[stageKey(x.w.n, x.s.id)] === undefined)
  const weekDone = (n: number) => STAGES.filter((s) => stages[stageKey(n, s.id)] !== undefined).length
  const weekNext = (n: number) => PATH.findIndex((s) => stages[stageKey(n, s.id)] === undefined)
  return { stages, next, weekDone, weekNext }
}

function WeekBar({ n }: { n: number }) {
  const { stages } = useProgress()
  return (
    <div className="segments tall" aria-hidden="true">
      {STAGES.map((s) => (
        <i key={s.id} className={stages[stageKey(n, s.id)] !== undefined ? 'done' : ''} />
      ))}
    </div>
  )
}

function Learn({ open, openWeek }: { open: (week: number, stage: number) => void; openWeek: (week: number) => void }) {
  const { next, weekDone, weekNext } = useNext()
  return (
    <>
      {!next && (
        <section className="hero">
          <h1>All {WEEKS.length} weeks complete. Go dance.</h1>
        </section>
      )}
      {WEEKS.map((w) => {
        const done = weekDone(w.n)
        const finished = weekNext(w.n) === -1
        return (
          <section key={w.n} className="week-card">
            <p className="eyebrow">
              Week {w.n} · {done} of {STAGES.length}
            </p>
            <h2>{w.title}</h2>
            <p className="muted">{w.tagline}</p>
            <WeekBar n={w.n} />
            <p className="card-game">🕹️ {w.game}</p>
            <div className="card-actions">
              <button className={`btn ${next?.w.n === w.n ? 'primary' : ''}`} onClick={() => openWeek(w.n)}>
                {finished ? 'Review' : done > 0 ? 'Continue' : 'Start'} week {w.n}
              </button>
              <button className="btn" onClick={() => open(w.n, FINALE_I)}>
                Play Game 🕹️
              </button>
            </div>
          </section>
        )
      })}
      <StartOver />
    </>
  )
}

function WeekPage({ n, open }: { n: number; open: (week: number, stage: number) => void }) {
  const { stages, weekDone, weekNext } = useNext()
  const w = WEEKS[n - 1]
  const upNext = weekNext(n)
  return (
    <>
      <section className="week">
        <header>
          <p className="eyebrow">
            Week {w.n} of {WEEKS.length} · {weekDone(w.n)} of {STAGES.length} stages complete
          </p>
          <h1>{w.title}</h1>
          <p className="muted">{w.tagline}</p>
        </header>
        <WeekBar n={w.n} />
        <div className="goals">
          <h3>What you will be able to do</h3>
          <ul>
            <li>{w.movementObjective}</li>
            <li>{w.wcsObjective}</li>
            <li>{w.socialObjective}</li>
          </ul>
        </div>
        {upNext !== -1 && (
          <button className="btn primary big" onClick={() => open(w.n, upNext)}>
            {upNext === FINALE_I ? 'Finish the week' : upNext === 0 ? 'Start' : 'Continue'}: {PATH[upNext].name}
          </button>
        )}
        <ol className="path">
          {PATH.map((s, i) => {
            const score = stages[stageKey(w.n, s.id)]
            const isNext = upNext === i
            return (
              <li key={s.id}>
                <button className={`stop ${score !== undefined ? 'done' : ''} ${isNext ? 'next' : ''}`} onClick={() => open(w.n, i)}>
                  <span className="stop-n">{score !== undefined ? '✓' : i === FINALE_I ? '♪' : i + 1}</span>
                  <span className="stop-text">
                    <b>{s.name}</b>
                    <small>{s.instruction}</small>
                  </span>
                  {score !== undefined ? <Stars score={score} /> : isNext ? <span className="stop-go">Up next</span> : null}
                </button>
              </li>
            )
          })}
        </ol>
      </section>
    </>
  )
}
