import { useMemo, useState } from 'react'
import { FINALE, STAGES, WEEKS } from './content/curriculum'
import { buildStage } from './content/lesson'
import type { Role } from './content/types'
import { Runner, Stars } from './screens/Runner'
import { RulesCard } from './steps/basic'
import { Ribbon } from './components/Ribbon'
import { stageKey, useProgress, useStore } from './state/store'
import logo from './assets/boogie-logo.jpg'

type View =
  | { name: 'learn' }
  | { name: 'lesson'; week: number; stage: number }
  | { name: 'done'; week: number; stage: number; score: number }

// What a week holds: the seven stages, then the social dance run-through.
const PATH = [...STAGES, FINALE]
const FINALE_I = STAGES.length

const ROLES: { id: Role; label: string; blurb: string }[] = [
  { id: 'leader', label: 'Leader', blurb: 'You suggest where the two of you go.' },
  { id: 'follower', label: 'Follower', blurb: 'You carry the movement through.' },
  { id: 'both', label: 'Both', blurb: 'You play every game from both sides.' },
]

export default function App() {
  const store = useStore()
  const progress = useProgress()
  const [view, setView] = useState<View>({ name: 'learn' })
  const home = () => setView({ name: 'learn' })

  if (!progress.role) return <Welcome onPick={(r) => store.setRole(r)} />

  if (view.name === 'lesson') return <Lesson week={view.week} stage={view.stage} onExit={home} onFinish={(score) => setView({ name: 'done', week: view.week, stage: view.stage, score })} />

  if (view.name === 'done') {
    const finale = view.stage === FINALE_I
    const nextWeek = finale ? view.week + 1 : view.week
    const hasNext = nextWeek <= WEEKS.length
    return (
      <div className="runner">
        <main className="runner-body">
          <div className="step finish">
            <p className="eyebrow">{finale ? `Week ${view.week} of ${WEEKS.length}` : `Week ${view.week} · stage ${view.stage + 1} of ${STAGES.length}`}</p>
            <h2>{finale ? `Week ${view.week} complete` : `${PATH[view.stage].name} done`}</h2>
            <Stars score={view.score} />
            {finale && <p className="lede">You can now {WEEKS[view.week - 1].wcsObjective.replace(/^./, (c) => c.toLowerCase())}</p>}
            {view.stage === FINALE_I - 1 && <p className="lede">All seven stages done. One thing left this week: put them together in a social dance.</p>}
            <div className="step-foot stack">
              {hasNext && (
                <button className="btn primary" onClick={() => setView({ name: 'lesson', week: nextWeek, stage: finale ? 0 : view.stage + 1 })}>
                  {finale ? `Start week ${nextWeek}` : `Next: ${PATH[view.stage + 1].name}`}
                </button>
              )}
              <button className="btn" onClick={home}>
                Back to the path
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="shell">
      <header className="top">
        <span className="wordmark">Boogie Buddy</span>
        <label className="role-pick" htmlFor="role">
          Dancing as
          <select id="role" value={progress.role} onChange={(e) => store.setRole(e.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </header>
      <main className="page">
        <Learn open={(week, stage) => setView({ name: 'lesson', week, stage })} />
      </main>
    </div>
  )
}

function Welcome({ onPick }: { onPick: (r: Role) => void }) {
  return (
    <div className="welcome">
      <div className="brand">
        <img src={logo} alt="Boogie: two dancers outlined in white neon" width="96" height="96" />
        <span className="wordmark big">Boogie Buddy</span>
      </div>
      <h1>West Coast Swing runs on two rules.</h1>
      <Ribbon count={0} live={false} />
      <RulesCard />
      <p className="lede">Your practice buddy for four weeks of West Coast Swing, on your phone and on your feet. No dance experience needed.</p>
      <h2>Who are you on the floor?</h2>
      <div className="role-cards">
        {ROLES.map((r) => (
          <button key={r.id} className={`role-card ${r.id}`} onClick={() => onPick(r.id)}>
            <b>{r.label}</b>
            <span>{r.blurb}</span>
          </button>
        ))}
      </div>
      <p className="muted small">Anyone can dance either role. You can switch at any time.</p>
    </div>
  )
}

function Lesson({ week, stage, onExit, onFinish }: { week: number; stage: number; onExit: () => void; onFinish: (score: number) => void }) {
  const store = useStore()
  const { role, bpm } = useProgress()
  const w = WEEKS[week - 1]
  const s = PATH[stage]
  // Built once per visit so shuffled questions do not change mid-lesson.
  const steps = useMemo(() => buildStage(w, stage, role ?? 'both'), [w, stage, role])
  return (
    <Runner
      key={`${week}-${stage}`}
      title={`Week ${week} · ${s.name}`}
      steps={steps}
      bpm={bpm}
      onExit={onExit}
      onWords={(words) => store.addWords(words.map((word) => ({ week, stage: s.name, word })))}
      onFinish={(score) => {
        store.completeStage(stageKey(week, s.id), score)
        onFinish(score)
      }}
    />
  )
}

function Learn({ open }: { open: (week: number, stage: number) => void }) {
  const { stages } = useProgress()
  const flat = WEEKS.flatMap((w) => PATH.map((s, i) => ({ w, s, i })))
  const next = flat.find((x) => stages[stageKey(x.w.n, x.s.id)] === undefined)
  const doneCount = Object.keys(stages).length
  const weekDone = (n: number) => STAGES.filter((s) => stages[stageKey(n, s.id)] !== undefined).length
  return (
    <>
      <section className="hero">
        {next ? (
          <>
            <p className="eyebrow">
              Week {next.w.n} of {WEEKS.length}
            </p>
            <h1>
              {weekDone(next.w.n)} of {STAGES.length} stages complete
            </h1>
            <div className="segments tall" aria-hidden="true">
              {STAGES.map((s) => (
                <i key={s.id} className={stages[stageKey(next.w.n, s.id)] !== undefined ? 'done' : ''} />
              ))}
            </div>
            <button className="btn primary big" onClick={() => open(next.w.n, next.i)}>
              {next.i === FINALE_I ? 'Finish the week' : doneCount === 0 ? 'Start' : 'Continue'}: {next.s.name}
            </button>
          </>
        ) : (
          <h1>All {WEEKS.length} weeks complete. Go dance.</h1>
        )}
      </section>
      {WEEKS.map((w) => (
        <section key={w.n} className="week">
          <header>
            <p className="eyebrow">
              Week {w.n} · {weekDone(w.n)} of {STAGES.length}
            </p>
            <h2>{w.focus}</h2>
            <p className="muted">{w.vocabLine}</p>
          </header>
          <details>
            <summary>What you will be able to do</summary>
            <ul>
              <li>{w.movementObjective}</li>
              <li>{w.wcsObjective}</li>
              <li>{w.socialObjective}</li>
            </ul>
          </details>
          <ol className="path">
            {PATH.map((s, i) => {
              const score = stages[stageKey(w.n, s.id)]
              const isNext = next?.w.n === w.n && next.i === i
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
      ))}
      <p className="muted small note">This is an early version. Nothing is saved yet, so refreshing the page clears your progress. Every stage is open, in any order.</p>
    </>
  )
}
