import { DANCE_EXPERIENCES, WSDC_LEVELS, type Role } from '@8bit/shared'
import { useNavigate } from 'react-router'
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
  const navigate = useNavigate()
  const competitor = !!d.competitor
  // A competitor goes on once they've said their level.
  const ready = !competitor || (!!d.level && d.level !== 'social')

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
            <button key={r.value} type="button" className="chip" aria-pressed={d.role === r.value} onClick={() => set({ role: r.value, starter: undefined })}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div className="onb-group-row">
        <span className="onb-group-label" id="choice-i-am">I’m a</span>
        <div className="onb-seg" role="group" aria-labelledby="choice-i-am" data-choice="I’m a">
          <button type="button" className="chip" aria-pressed={!competitor} onClick={() => set({ competitor: false, level: 'social', starter: undefined })}>Social dancer</button>
          <button type="button" className="chip" aria-pressed={competitor} onClick={() => set({ competitor: true, level: undefined, starter: undefined })}>Competitor</button>
        </div>
      </div>
      {!competitor && (
        <div className="onb-group-row">
          <span className="onb-group-label" id="choice-experience">Danced</span>
          <div className="onb-seg onb-experience" role="group" aria-labelledby="choice-experience" data-choice="Danced">
            {DANCE_EXPERIENCES.map((x) => (
              <button key={x.id} type="button" className="chip" aria-pressed={d.experience === x.id} title={x.label} onClick={() => set({ experience: x.id, starter: undefined })}>{x.short}</button>
            ))}
          </div>
        </div>
      )}
      {competitor && (
        <div className="onb-group">
          <span className="onb-group-label" id="choice-level">My level</span>
          <div className="onb-levels" role="group" aria-labelledby="choice-level" data-choice="My level">
            {WSDC_LEVELS.map((l) => (
              <button key={l.id} type="button" className="chip" aria-pressed={d.level === l.id} onClick={() => set({ level: l.id, starter: undefined })}>{l.label}</button>
            ))}
          </div>
        </div>
      )}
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
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={!ready}
          onClick={() => {
            journey('character_made', { role: d.role, from: d.from, level: d.level ?? 'social', experience: d.experience ?? 'unsaid' })
            void navigate('/start/drills')
          }}
        >
          {ready ? 'Next' : 'Pick your level'}
        </button>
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
