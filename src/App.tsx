import { useMemo, useState } from 'react'
import { FINALE, GAME_ORDER, STAGES, WEEKS } from './content/curriculum'
import { buildStage } from './content/lesson'
import type { Role, Step } from './content/types'
import { MuteButton, Runner, Stars } from './screens/Runner'
import { Menu } from './screens/Menu'
import { Ribbon } from './components/Ribbon'
import { DanceGame } from './steps/DanceGame'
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

  return <GamePage key={`${week}-${progress.role}`} week={week} role={progress.role} menu={menu(false)} onWeek={toGame} />
}

/** Home: this week's game, with the seven sections of the week below it. */
function GamePage({ week, role, menu, onWeek }: { week: number; role: Role; menu: React.ReactNode; onWeek: (n: number) => void }) {
  const store = useStore()
  const { bpm, stages } = useProgress()
  const w = WEEKS[week - 1]
  const social = useMemo(() => buildStage(w, FINALE_I, role)[0] as Extract<Step, { kind: 'social' }>, [w, role])
  const [moment, setMoment] = useState(-1)
  const [run, setRun] = useState(0)
  const [finished, setFinished] = useState(false)
  // A moment you have played through counts its stage as done.
  const restart = () => {
    setFinished(false)
    setMoment(-1)
    setRun(run + 1)
  }
  const reach = (i: number) => {
    setMoment(i)
    for (let k = 0; k < i; k++) {
      const id = STAGES[GAME_ORDER[k]].id
      if (stages[stageKey(week, id)] === undefined) store.completeStage(stageKey(week, id), 1)
    }
  }
  return (
    <div className="shell">
      <header className="runner-top">
        {menu}
        <button className="icon-btn" onClick={restart} aria-label={`Restart week ${week}`} title={`Restart week ${week}`}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 12a8 8 0 1 0 2.4-5.7" />
            <path d="M4 4v4.5h4.5" />
          </svg>
        </button>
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
              <button className="btn" onClick={restart}>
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
        {!finished && <Section index={Math.max(0, moment)} now={moment >= 0} />}
      </main>
    </div>
  )
}

/** The stage that goes with the moment on screen: just its name and what it is about. */
function Section({ index, now }: { index: number; now: boolean }) {
  // `index` is the moment in the game; the game plays the solo stages first.
  const s = STAGES[GAME_ORDER[index]]
  return (
    <section className={`section ${now ? 'now' : ''}`} aria-live="polite">
      <span className="stop-n">{index + 1}</span>
      <span className="stop-text">
        <b>{s.name}</b>
        <small>{s.instruction}</small>
      </span>
    </section>
  )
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
