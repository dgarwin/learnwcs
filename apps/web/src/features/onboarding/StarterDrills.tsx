import { STARTER_CATALOG, STARTER_DEFAULT } from '@8bit/shared'
import { useNavigate } from 'react-router'
import { Icon } from '../../pixel/icons.tsx'
import { useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

/**
 * Step 2. Pick the collections to start with, from the starter catalog
 * (packages/shared starter.ts, kept in git). They go into the new library at
 * the save step. The first is picked until they change it; skipping picks none.
 */
export function StarterDrills() {
  const [d, set] = useDraft()
  const navigate = useNavigate()
  const next = '/start/save'
  const picked = d.starter ?? STARTER_DEFAULT
  const toggle = (id: string) => set({ starter: picked.includes(id) ? picked.filter((x) => x !== id) : STARTER_CATALOG.map((c) => c.id).filter((x) => x === id || picked.includes(x)) })

  return (
    <main className="screen onb" data-testid="screen-start-drills">
      <StepHead step={2} back="/start/dancer" />
      <h1>Pick drills to start</h1>
      <p className="onb-lede">Added to your library. Change them later.</p>
      <div className="onb-collections" role="group" aria-label="Starter collections" data-choice="Starter collections">
        {STARTER_CATALOG.map((c) => {
          const on = picked.includes(c.id)
          return (
            <button key={c.id} type="button" className="onb-collection" aria-pressed={on} onClick={() => toggle(c.id)} data-testid={`starter-${c.id}`}>
                <Icon name="book" size={24} />
                <span className="onb-collection-text">
                  <b>{c.name}</b>
                  <small>{c.drills.length} drills · {c.blurb}</small>
                </span>
                <span className="onb-check" aria-hidden="true">{on ? '✓' : ''}</span>
            </button>
          )
        })}
      </div>
      <div className="onb-spacer" />
      <div className="onb-actions">
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => {
            set({ starter: picked })
            journey('studio_set', { starter: picked.length })
            void navigate(next)
          }}
        >
          {picked.length ? `Next: add ${picked.length === 1 ? '1 collection' : `${picked.length} collections`}` : 'Next'}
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
          Skip: I’ll find my own
        </button>
      </div>
    </main>
  )
}
