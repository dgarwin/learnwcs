import { SKILLS, STARTER_DRILLS, tutorialCircuit, type StarterDrill } from '@8bit/shared'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../pixel/icons.tsx'
import { pickedDrills, useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

/**
 * Step 2. Pick the drills to start with (packages/shared starter.ts, kept in
 * git): two each for frame, acceleration, timing, musicality and character,
 * the same for every level. The tutorial collection comes first, ticked, and
 * can't be unticked: everyone gets it. Tapping a drill adds it, and says what
 * it is underneath. They go into the new library at the save step. Skipping
 * picks none (but the tutorial).
 */
export function StarterDrills() {
  const [d, set] = useDraft()
  const navigate = useNavigate()
  const next = '/start/save'
  const picked = pickedDrills(d.starter)
  const [about, setAbout] = useState<StarterDrill | null>(null)
  const toggle = (x: StarterDrill) => {
    const on = picked.includes(x.id)
    set({ starter: on ? picked.filter((id) => id !== x.id) : STARTER_DRILLS.map((s) => s.id).filter((id) => id === x.id || picked.includes(id)) })
    setAbout(on ? null : x)
  }
  const tutorial = tutorialCircuit()

  return (
    <main className="screen onb" data-testid="screen-start-drills">
      <StepHead step={2} back="/start/dancer" />
      <h1>Pick drills to start</h1>
      <div className="onb-collection onb-collection-locked" data-testid="starter-tutorial">
        <Icon name="book" size={24} />
        <span className="onb-collection-text">
          <b>The tutorial</b>
          <small>{tutorial.steps.length === 1 ? '1 drill' : `${tutorial.steps.length} drills`} · always included</small>
        </span>
        <span className="onb-check" aria-hidden="true">✓</span>
      </div>
      <div className="onb-skills">
        {SKILLS.map((s) => (
          <div key={s.id} className="onb-skill" role="group" aria-labelledby={`skill-${s.id}`} data-choice={s.label}>
            <b id={`skill-${s.id}`} className="onb-skill-label">{s.label}</b>
            <span className="onb-skill-chips">
              {STARTER_DRILLS.filter((x) => x.skill === s.id).map((x) => (
                <button key={x.id} type="button" className="chip" aria-pressed={picked.includes(x.id)} aria-label={`${s.label}: ${x.part.toLowerCase()}`} onClick={() => toggle(x)} data-testid={`starter-${x.id}`}>
                  {x.part}
                </button>
              ))}
            </span>
          </div>
        ))}
      </div>
      <p className="muted onb-skill-about" role="status" data-testid="starter-about">
        {about ? about.blurb : 'Tap any to add it. They’re the same for every level.'}
      </p>
      <div className="onb-spacer" />
      <div className="onb-actions">
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => {
            set({ starter: picked })
            journey('studio_set', { starter: picked.length, suggested: false })
            void navigate(next)
          }}
          data-testid="starter-next"
        >
          {picked.length ? `Next: add ${picked.length === 1 ? '1 drill' : `${picked.length} drills`}` : 'Next'}
        </button>
        <button
          type="button"
          className="btn btn-block onb-skip"
          onClick={() => {
            set({ starter: [] })
            journey('studio_skipped')
            void navigate(next)
          }}
        >
          Skip: just the tutorial
        </button>
      </div>
    </main>
  )
}
