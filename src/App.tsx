import { useEffect, useMemo, useState } from 'react'
import { FINALE, STAGES, WEEKS } from './content/curriculum'
import { buildStage } from './content/lesson'
import type { Role, Step } from './content/types'
import { MuteButton, Runner, Stars } from './screens/Runner'
import { Menu } from './screens/Menu'
import { Ribbon } from './components/Ribbon'
import { DanceGame } from './steps/DanceGame'
import { NewWords } from './steps/basic'
import { stageKey, useProgress, useStore, type Place } from './state/store'
import logo from './assets/boogie-logo.jpg'
import dancing from './assets/boogie-dance.gif'

const FINALE_I = STAGES.length

const ROLES: { id: Role; label: string; blurb: string }[] = [
  { id: 'leader', label: 'Leader', blurb: 'You suggest where the two of you go.' },
  { id: 'follower', label: 'Follower', blurb: 'You carry the movement through.' },
]

export default function App() {
  const store = useStore()
  const progress = useProgress()
  const setView = (v: Place) => store.setPlace(v)

  if (!progress.role)
    return (
      <Welcome
        onPick={(r) => {
          store.setRole(r)
          setView({ name: 'game', week: 1 })
        }}
      />
    )

  // The week you are on: the first whose game you have not finished.
  const current = WEEKS.find((w) => progress.stages[stageKey(w.n, FINALE.id)] === undefined)?.n ?? WEEKS.length
  const view = progress.place
  const week = 'week' in view ? view.week : current
  const toGame = (n = week) => setView({ name: 'game', week: n })
  const menu = (inDrill: boolean) => <Menu week={week} onWeek={toGame} onBackToGame={inDrill ? () => toGame() : undefined} />

  if (view.name === 'lesson') {
    return (
      <Lesson
        key={`${view.week}-${view.stage}`}
        week={view.week}
        stage={view.stage}
        startAt={view.step}
        menu={menu(true)}
        onStep={(step) => setView({ name: 'lesson', week: view.week, stage: view.stage, step })}
        onFinish={(score) => setView({ name: 'done', week: view.week, stage: view.stage, score })}
      />
    )
  }

  if (view.name === 'done') {
    return (
      <div className="runner">
        <header className="runner-top">{menu(true)}</header>
        <main className="runner-body">
          <div className="step finish">
            <p className="eyebrow">Week {view.week} · practice</p>
            <h2>{STAGES[view.stage]?.name ?? 'Practice'} done</h2>
            <Stars score={view.score} />
            <div className="step-foot stack">
              <button className="btn primary" onClick={() => toGame(view.week)}>
                Back to the game 🕹️
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return <GamePage key={`${week}-${progress.role}`} week={week} role={progress.role} menu={menu(false)} onPractise={(stage) => setView({ name: 'lesson', week, stage, step: 0 })} onWeek={toGame} />
}

/** Home: this week's game, with the seven sections of the week below it. */
function GamePage({ week, role, menu, onPractise, onWeek }: { week: number; role: Role; menu: React.ReactNode; onPractise: (stage: number) => void; onWeek: (n: number) => void }) {
  const store = useStore()
  const { bpm, stages } = useProgress()
  const w = WEEKS[week - 1]
  const social = useMemo(() => buildStage(w, FINALE_I, role)[0] as Extract<Step, { kind: 'social' }>, [w, role])
  const [moment, setMoment] = useState(-1)
  const [run, setRun] = useState(0)
  const [finished, setFinished] = useState(false)
  // A moment you have played through counts its stage as done.
  const reach = (i: number) => {
    setMoment(i)
    for (let k = 0; k < i; k++) if (stages[stageKey(week, STAGES[k].id)] === undefined) store.completeStage(stageKey(week, STAGES[k].id), 1)
  }
  return (
    <div className="shell">
      <header className="runner-top">
        {menu}
        <div className="runner-meta">
          <span>
            Week {week}: {w.title}
          </span>
          <div className="segments" aria-hidden="true">
            {STAGES.map((s, i) => (
              <i key={s.id} className={i < moment || finished ? 'done' : i === moment ? 'now' : ''} />
            ))}
          </div>
        </div>
        <MuteButton />
      </header>
      <main className="page game-page">
        {finished ? (
          <section className="week-done">
            <p className="eyebrow">
              Week {week} of {WEEKS.length}
            </p>
            <h2>Week {week} complete!</h2>
            <Stars score={1} />
            <p className="lede">You can now {w.wcsObjective.replace(/^./, (c) => c.toLowerCase())}</p>
            <div className="stack">
              {week < WEEKS.length && (
                <button className="btn primary big" onClick={() => onWeek(week + 1)}>
                  Play week {week + 1} 🕹️
                </button>
              )}
              <button
                className="btn"
                onClick={() => {
                  setFinished(false)
                  setMoment(-1)
                  setRun(run + 1)
                }}
              >
                Play week {week} again
              </button>
            </div>
          </section>
        ) : (
          <DanceGame
            key={run}
            step={social}
            bpm={bpm}
            onMoment={reach}
            onDone={() => {
              reach(STAGES.length)
              store.completeStage(stageKey(week, FINALE.id), 1)
              setFinished(true)
            }}
          />
        )}
        <section className="sections" aria-label={`Week ${week}, step by step`}>
          <p className="eyebrow">Week {week}, step by step</p>
          {STAGES.map((s, i) => (
            <Section key={s.id} week={week} index={i} role={role} now={i === moment} done={stages[stageKey(week, s.id)] !== undefined} onPractise={() => onPractise(i)} />
          ))}
        </section>
      </main>
    </div>
  )
}

/** One stage of the week, opened when the game reaches its moment. */
function Section({ week, index, role, now, done, onPractise }: { week: number; index: number; role: Role; now: boolean; done: boolean; onPractise: () => void }) {
  const s = STAGES[index]
  const steps = useMemo(() => buildStage(WEEKS[week - 1], index, role), [week, index, role])
  const [open, setOpen] = useState(now)
  useEffect(() => {
    if (now) setOpen(true)
  }, [now])
  return (
    <details className={`section ${now ? 'now' : ''} ${done ? 'done' : ''}`} open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>
        <span className="stop-n">{done ? '✓' : index + 1}</span>
        <span className="stop-text">
          <b>{s.name}</b>
          <small>{s.instruction}</small>
        </span>
        {now && <span className="stop-go">Now</span>}
      </summary>
      <div className="section-body">
        {steps.map((st, k) => (
          <SectionStep key={k} step={st} />
        ))}
        <button className="btn" onClick={onPractise}>
          Practise {s.name}
        </button>
      </div>
    </details>
  )
}

/** A step from a stage, shown as something to read rather than to play through. */
function SectionStep({ step }: { step: Step }) {
  switch (step.kind) {
    case 'info':
      return (
        <div className="section-step">
          {/* The week's own intro is already in the header. */}
          {!step.title.startsWith('Week ') && (
            <>
              <h4>{step.title}</h4>
              {step.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </>
          )}
          <NewWords terms={step.terms} />
        </div>
      )
    case 'word':
      return (
        <div className="section-step">
          <p>{step.prompt}</p>
          <p className="muted small">{step.hint}</p>
          <NewWords terms={step.terms} />
        </div>
      )
    case 'move':
      return (
        <div className="section-step">
          <p>{step.instruction}</p>
          <p className="criteria">
            <b>You’ve got it when:</b> {step.success}
          </p>
          {step.solo && <p className="muted small">{step.solo}</p>}
          <NewWords terms={step.terms} />
        </div>
      )
    case 'quiz':
      return (
        <div className="section-step">
          <p className="muted small">
            Quiz: {step.title}, {step.questions.length} questions. Try it in Practise.
          </p>
        </div>
      )
    default:
      return null
  }
}

function Welcome({ onPick }: { onPick: (r: Role) => void }) {
  return (
    <div className="welcome">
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
          <button key={r.id} className={`role-card ${r.id}`} onClick={() => onPick(r.id)}>
            <b>{r.label}</b>
            <span>{r.blurb}</span>
          </button>
        ))}
      </div>
      <p className="muted small">Anyone can dance either role. You can switch any time from the ☰ menu.</p>
    </div>
  )
}

function Lesson({ week, stage, startAt, menu, onStep, onFinish }: { week: number; stage: number; startAt: number; menu: React.ReactNode; onStep: (step: number) => void; onFinish: (score: number) => void }) {
  const store = useStore()
  const { role, bpm } = useProgress()
  const w = WEEKS[week - 1]
  const s = STAGES[stage] ?? FINALE
  // Built once per visit so shuffled questions do not change mid-lesson.
  const steps = useMemo(() => buildStage(w, stage, role ?? 'leader'), [w, stage, role])
  return (
    <Runner
      key={`${week}-${stage}`}
      title={`Week ${week} · ${s.name}`}
      steps={steps}
      bpm={bpm}
      menu={menu}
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
