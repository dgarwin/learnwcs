import type { Role } from '@8bit/shared'
import { Link } from 'react-router'
import { Sprite } from '../../pixel/Sprite.tsx'
import { PALETTES } from '../studio/look.ts'
import { useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { ChoiceGroup, StepHead } from './parts.tsx'

const ROLES = [
  { value: 'lead', label: 'Lead' },
  { value: 'follow', label: 'Follow' },
  { value: 'both', label: 'Both' },
] as const satisfies readonly { value: Role; label: string }[]

const swatches = (part: keyof typeof PALETTES) =>
  PALETTES[part].colors.map((c, i) => ({ value: c as string, label: `${PALETTES[part].label} ${i + 1}`, color: c }))

/** S2. The character maker: role, hair, skin, outfit. Not skippable. */
export function MakeDancer({ back }: { back?: string }) {
  const [d, set] = useDraft()
  const look = d.sprite
  const pick = (patch: Partial<typeof look>) => set({ sprite: { ...look, ...patch } })

  return (
    <main className="screen onb" data-testid="screen-start-dancer">
      <StepHead step={1} back={back} />
      <h1>Make your dancer</h1>
      <div className="onb-stage" style={{ height: 180 }}>
        <Sprite look={look} pose="dance" size={4} aria-label="Your dancer" data-testid="maker-sprite" />
      </div>
      <ChoiceGroup label="I dance" kind="role" choices={ROLES} value={d.role} onChange={(role) => set({ role })} />
      <ChoiceGroup
        label="Hair"
        kind="swatch"
        choices={swatches('hair')}
        value={look.hair}
        onChange={(hair) => pick({ hair })}
        aside={
          <ChoiceInline
            label="Hair length"
            choices={[{ value: false, label: 'Short' }, { value: true, label: 'Long' }]}
            value={look.hairLong}
            onChange={(hairLong) => pick({ hairLong })}
          />
        }
      />
      <ChoiceGroup label="Skin" kind="swatch" choices={swatches('skin')} value={look.skin} onChange={(skin) => pick({ skin })} />
      <ChoiceGroup label="Outfit" kind="swatch" choices={swatches('top')} value={look.top} onChange={(top) => pick({ top })} />
      <div className="onb-spacer" />
      <div className="onb-actions">
        <Link
          to="/start/catchphrase"
          className="btn btn-primary btn-block"
          onClick={() => journey('character_made', { role: d.role, from: d.from })}
        >
          Next
        </Link>
      </div>
    </main>
  )
}

/** A small two-way choice beside a group's label (hair length). */
function ChoiceInline({ label, choices, value, onChange }: {
  label: string
  choices: readonly { value: boolean; label: string }[]
  value: boolean
  onChange: (v: boolean) => void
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
