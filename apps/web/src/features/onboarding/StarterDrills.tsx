import { STARTER_CATALOG, starterSuggest, tutorialCircuit, type StarterCollection } from '@8bit/shared'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../pixel/icons.tsx'
import { useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

/**
 * Step 2. Pick the collections to start with, from the starter catalog
 * (packages/shared starter.ts, kept in git). The tutorial collection comes
 * first, ticked, and can't be unticked: everyone gets it. Then the one
 * suggested for them (by level for a competitor, else by experience; a
 * lead's, a follow's, or both for someone who dances both), ticked
 * until they change it; the other collections are a tap away. They go into
 * the new library at the save step. Skipping picks none (but the tutorial).
 */
export function StarterDrills() {
  const [d, set] = useDraft()
  const navigate = useNavigate()
  const next = '/start/save'
  const suggested = starterSuggest(d)
  const picked = d.starter ?? suggested
  const [more, setMore] = useState(false)
  const order = STARTER_CATALOG.map((c) => c.id)
  const toggle = (id: string) => set({ starter: picked.includes(id) ? picked.filter((x) => x !== id) : order.filter((x) => x === id || picked.includes(x)) })
  const first = STARTER_CATALOG.filter((c) => suggested.includes(c.id))
  const tutorial = tutorialCircuit()

  return (
    <main className="screen onb" data-testid="screen-start-drills">
      <StepHead step={2} back="/start/dancer" />
      <h1>Pick drills to start</h1>
      <div className="onb-collections" role="group" aria-label="Starter collections" data-choice="Starter collections">
        <div className="onb-collection onb-collection-locked" data-testid="starter-tutorial">
          <Icon name="book" size={24} />
          <span className="onb-collection-text">
            <b>The tutorial</b>
            <small>{tutorial.steps.length} drills · always included: practice, collections, sharing, discover, friends</small>
          </span>
          <span className="onb-check" aria-hidden="true">✓</span>
        </div>
        {!more && first.map((c) => <Row key={c.id} c={c} on={picked.includes(c.id)} onToggle={toggle} suggested />)}
      </div>
      {/* All of them, in groups of at most six: social dancers and competitors, leads and follows. */}
      {more && GROUPS.map((g) => (
        <section key={g.label} className="stack" style={{ gap: 5 }}>
          <h2 className="onb-group-label" id={`starter-${g.key}`}>{g.label}</h2>
          <div className="onb-collections" role="group" aria-labelledby={`starter-${g.key}`} data-choice={g.label}>
            {STARTER_CATALOG.filter(g.has).map((c) => <Row key={c.id} c={c} on={picked.includes(c.id)} onToggle={toggle} suggested={suggested.includes(c.id)} />)}
          </div>
        </section>
      ))}
      {!more && (
        <button type="button" className="btn btn-block" onClick={() => setMore(true)} data-testid="starter-more">
          See all {STARTER_CATALOG.length} collections
        </button>
      )}
      <div className="onb-spacer" />
      <div className="onb-actions">
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => {
            set({ starter: picked })
            journey('studio_set', { starter: picked.length, suggested: suggested.every((id) => picked.includes(id)) })
            void navigate(next)
          }}
        >
          {picked.length ? `Next: add ${picked.length + 1} collections` : 'Next'}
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

const GROUPS: { key: string; label: string; has: (c: StarterCollection) => boolean }[] = [
  { key: 'social-lead', label: 'For social dancers who lead', has: (c) => 'experience' in c.for && c.for.role === 'lead' },
  { key: 'social-follow', label: 'For social dancers who follow', has: (c) => 'experience' in c.for && c.for.role === 'follow' },
  { key: 'comp-lead', label: 'For competitors who lead', has: (c) => 'level' in c.for && c.for.role === 'lead' },
  { key: 'comp-follow', label: 'For competitors who follow', has: (c) => 'level' in c.for && c.for.role === 'follow' },
]

function Row({ c, on, onToggle, suggested }: { c: StarterCollection; on: boolean; onToggle: (id: string) => void; suggested?: boolean }) {
  return (
    <button type="button" className="onb-collection" aria-pressed={on} onClick={() => onToggle(c.id)} data-testid={`starter-${c.id}`}>
      <Icon name="book" size={24} />
      <span className="onb-collection-text">
        <b>{c.name}</b>
        <small>{suggested ? 'Suggested for you · ' : ''}{c.drills.length} drills · {c.blurb}</small>
      </span>
      <span className="onb-check" aria-hidden="true">{on ? '✓' : ''}</span>
    </button>
  )
}
