import { useMemo, useState } from 'react'
import { KEEP_OR_CHANGE, RULES_QUIZ, STAGES, WEEKS, patternQuiz, shuffle } from './content/curriculum'
import { buildStage } from './content/lesson'
import type { Role, Step } from './content/types'
import { Runner, Stars } from './screens/Runner'
import { RulesCard } from './steps/basic'
import { Ribbon } from './components/Ribbon'
import { stageKey, useProgress, useStore } from './state/store'

type View =
  | { name: 'learn' | 'play' | 'words' }
  | { name: 'lesson'; week: number; stage: number }
  | { name: 'done'; week: number; stage: number; score: number }
  | { name: 'game'; title: string; step: Step }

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
    const stage = STAGES[view.stage]
    const last = view.stage + 1 >= STAGES.length
    const nextWeek = last ? view.week + 1 : view.week
    const hasNext = nextWeek <= WEEKS.length
    return (
      <div className="runner">
        <main className="runner-body">
          <div className="step finish">
            <p className="eyebrow">
              Week {view.week} · stage {view.stage + 1} of 7
            </p>
            <h2>{stage.name} done</h2>
            <Stars score={view.score} />
            <div className="cue">
              <span>At a social dance, this stage is</span>
              <b>{stage.socialCue}</b>
            </div>
            {last && <p className="lede">That is all of week {view.week}. Goal: {WEEKS[view.week - 1].wcsObjective.toLowerCase().replace(/\.$/, '')}.</p>}
            <div className="step-foot stack">
              {hasNext && (
                <button className="btn primary" onClick={() => setView({ name: 'lesson', week: nextWeek, stage: last ? 0 : view.stage + 1 })}>
                  {last ? `Start week ${nextWeek}` : `Next: ${STAGES[view.stage + 1].name}`}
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

  if (view.name === 'game') return <Runner title={view.title} steps={[view.step]} bpm={progress.bpm} onExit={() => setView({ name: 'play' })} onFinish={() => setView({ name: 'play' })} />

  return (
    <div className="shell">
      <header className="top">
        <span className="wordmark">
          Up<i>beat</i>
        </span>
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
        {view.name === 'learn' && <Learn open={(week, stage) => setView({ name: 'lesson', week, stage })} />}
        {view.name === 'play' && <Play open={(title, step) => setView({ name: 'game', title, step })} />}
        {view.name === 'words' && <Words />}
      </main>
      <nav className="tabs" aria-label="Sections">
        {(['learn', 'play', 'words'] as const).map((t) => (
          <button key={t} className={view.name === t ? 'on' : ''} aria-current={view.name === t ? 'page' : undefined} onClick={() => setView({ name: t })}>
            {t === 'learn' ? 'Learn' : t === 'play' ? 'Play' : 'Words'}
          </button>
        ))}
      </nav>
    </div>
  )
}

function Welcome({ onPick }: { onPick: (r: Role) => void }) {
  return (
    <div className="welcome">
      <span className="wordmark">
        Up<i>beat</i>
      </span>
      <h1>West Coast Swing runs on two rules.</h1>
      <Ribbon count={0} live={false} />
      <RulesCard />
      <p className="lede">Four weeks of short games, on your phone and on your feet. No dance experience needed.</p>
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
  const s = STAGES[stage]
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
  const flat = WEEKS.flatMap((w) => STAGES.map((s, i) => ({ w, s, i })))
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
              {doneCount === 0 ? 'Start' : 'Continue'}: {next.s.name}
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
            {STAGES.map((s, i) => {
              const score = stages[stageKey(w.n, s.id)]
              const isNext = next?.w.n === w.n && next.i === i
              return (
                <li key={s.id}>
                  <button className={`stop ${score !== undefined ? 'done' : ''} ${isNext ? 'next' : ''}`} onClick={() => open(w.n, i)}>
                    <span className="stop-n">{score !== undefined ? '✓' : i + 1}</span>
                    <span className="stop-text">
                      <b>{s.name}</b>
                      <small>{s.socialCue}</small>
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

function Play({ open }: { open: (title: string, step: Step) => void }) {
  const store = useStore()
  const { bpm } = useProgress()
  const games: { title: string; tag: string; blurb: string; make: () => Step }[] = [
    { title: 'Boom and tick', tag: 'Week 1 · everyone', blurb: 'Tap the down beats, then the up beats.', make: () => ({ kind: 'beattap' }) },
    { title: 'Park on the star', tag: 'Week 1 · leader', blurb: 'Ask on the down beat. Settle where you planned.', make: () => ({ kind: 'park' }) },
    { title: 'Keep moving, or change?', tag: 'Week 1 · follower', blurb: 'Did something act on you?', make: () => ({ kind: 'quiz', title: 'Keep moving, or change?', questions: shuffle(KEEP_OR_CHANGE).slice(0, 6) }) },
    { title: 'Send your partner', tag: 'Week 2 · leader', blurb: 'Left, right, or toward you, by moving your body.', make: () => ({ kind: 'pattern', mode: 'lead', heights: false, music: true }) },
    { title: 'Read the lead', tag: 'Week 2 · follower', blurb: 'See the leader’s move. Say where you go.', make: () => ({ kind: 'pattern', mode: 'read', heights: false, music: false }) },
    { title: 'Echo the feet', tag: 'Week 3 · everyone', blurb: 'Walk, triple, quad. Hear it, tap it.', make: () => ({ kind: 'footwork', mode: 'echo' }) },
    { title: 'Your feet lead', tag: 'Week 3 · leader', blurb: 'Change your step speed. Your partner copies.', make: () => ({ kind: 'footwork', mode: 'free' }) },
    { title: 'Send your partner: arms', tag: 'Week 4 · leader', blurb: 'Add arm height. Find the underarm turns.', make: () => ({ kind: 'pattern', mode: 'lead', heights: true, music: true }) },
    { title: 'Read the lead: arms', tag: 'Week 4 · follower', blurb: 'High arm or low arm changes your path.', make: () => ({ kind: 'pattern', mode: 'read', heights: true, music: false }) },
    { title: 'Name that pattern', tag: 'Weeks 2–4 · everyone', blurb: 'Five patterns, shuffled.', make: () => ({ kind: 'quiz', title: 'Name that pattern', questions: shuffle(patternQuiz(['LSP', 'RSP', 'SP', 'RSU', 'LSU'])) }) },
    { title: 'The two rules', tag: 'Week 1 · everyone', blurb: 'Three quick questions.', make: () => ({ kind: 'quiz', title: 'The two rules', questions: RULES_QUIZ }) },
  ]
  return (
    <>
      <section className="hero">
        <h1>Play any game.</h1>
        <div className="tempo">
          <span>Music speed</span>
          <div className="seg" role="group" aria-label="Music speed">
            {[
              [80, 'Slow'],
              [92, 'Medium'],
              [104, 'Quick'],
            ].map(([v, label]) => (
              <button key={v} className={bpm === v ? 'on' : ''} aria-pressed={bpm === v} onClick={() => store.setBpm(v as number)}>
                {label} <small>{v}</small>
              </button>
            ))}
          </div>
        </div>
      </section>
      <ul className="games">
        {games.map((g) => (
          <li key={g.title}>
            <button onClick={() => open(g.title, g.make())}>
              <small>{g.tag}</small>
              <b>{g.title}</b>
              <span>{g.blurb}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function Words() {
  const { words } = useProgress()
  return (
    <>
      <section className="hero">
        <h1>Words for what you feel and do.</h1>
        <p className="muted">Tap a word to check that you remember what it means.</p>
      </section>
      {WEEKS.map((w) => (
        <section key={w.n} className="week">
          <header>
            <p className="eyebrow">
              Week {w.n} · {w.focus}
            </p>
          </header>
          <div className="glossary">
            {w.terms.map((t) => (
              <details key={t.term}>
                <summary>{t.term}</summary>
                <p>{t.def}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <section className="week">
        <header>
          <p className="eyebrow">Your own words</p>
        </header>
        {words.length === 0 ? (
          <p className="muted">Words you choose in the mindfulness stages collect here.</p>
        ) : (
          <ul className="my-words">
            {words.map((x, i) => (
              <li key={i}>
                <b>{x.word}</b>
                <small>
                  Week {x.week} · {x.stage}
                </small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
