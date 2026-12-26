import type { Role } from '@8bit/shared'
import { Link } from 'react-router'
import { Sprite } from '../../pixel/Sprite.tsx'
import { ChainPicker } from '../studio/ChainPicker.tsx'
import { useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

const ROLES = [
  { value: 'lead', label: 'Lead' },
  { value: 'follow', label: 'Follow' },
  { value: 'both', label: 'Both' },
] as const satisfies readonly { value: Role; label: string }[]

/**
 * S2. Make your dancer: lead or follow, hair length, a tee or crop top, and
 * chains. Not skippable. Everything else (colours, the room, a catchphrase,
 * your move) starts the same for everyone and is changed later in Edit my
 * studio.
 */
export function MakeDancer({ back }: { back?: string }) {
  const [d, set] = useDraft()
  const look = d.sprite
  const pick = (patch: Partial<typeof look>) => set({ sprite: { ...look, ...patch } })

  return (
    <main className="screen onb" data-testid="screen-start-dancer">
      <StepHead step={1} back={back} />
      <div className="onb-maker-head">
        <h1>Make your dancer</h1>
        <div className="onb-stage onb-maker-stage">
          <Sprite look={look} pose="dance" size={3} aria-label="Your dancer" data-testid="maker-sprite" />
        </div>
      </div>
      <div className="onb-group-row">
        <span className="onb-group-label" id="choice-i-dance">I dance</span>
        <div className="onb-seg" role="group" aria-labelledby="choice-i-dance" data-choice="I dance">
          {ROLES.map((r) => (
            <button key={r.value} type="button" className="chip" aria-pressed={d.role === r.value} onClick={() => set({ role: r.value })}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div className="onb-group-row">
        <span className="onb-group-label">Hair</span>
        <ChoiceInline
          label="Hair length"
          choices={[{ value: false, label: 'Short' }, { value: true, label: 'Long' }]}
          value={look.hairLong}
          onChange={(hairLong) => pick({ hairLong })}
        />
      </div>
      <div className="onb-group-row">
        <span className="onb-group-label">Top</span>
        <ChoiceInline
          label="Shirt"
          choices={[{ value: false, label: 'Tee' }, { value: true, label: 'Crop top' }]}
          value={look.crop ?? false}
          onChange={(crop) => set({ sprite: crop ? { ...look, crop: true } : (({ crop: _drop, ...rest }) => rest)(look) })}
        />
      </div>
      <ChainPicker chains={look.chains ?? []} onChange={(chains) => pick({ chains })} />
      <p className="onb-note" data-testid="maker-later">You can change colours, your catchphrase and more later, in your studio.</p>
      <div className="onb-spacer" />
      <div className="onb-actions">
        <Link
          to="/start/drills"
          className="btn btn-primary btn-block"
          onClick={() => {
            journey('character_made', { role: d.role, from: d.from })
          }}
        >
          Next
        </Link>
      </div>
    </main>
  )
}

/** A small two-way choice beside a group's label (hair length, shoes). */
function ChoiceInline<T extends string | boolean>({ label, choices, value, onChange }: {
  label: string
  choices: readonly { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="onb-seg" role="group" aria-label={label} data-choice={label}>
      {choices.map((c) => (
        <button key={c.label} type="button" className="chip" aria-pressed={c.value === value} onClick={() => onChange(c.value)}>
          {c.label}
        </button>
      ))}
    </div>
  )
}
