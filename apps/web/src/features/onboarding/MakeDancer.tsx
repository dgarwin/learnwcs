import type { Role } from '@8bit/shared'
import { Link } from 'react-router'
import { Sprite } from '../../pixel/Sprite.tsx'
import { ChainPicker } from '../studio/ChainPicker.tsx'
import { PALETTES } from '../studio/look.ts'
import { useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { ChoiceGroup, StepHead } from './parts.tsx'

const ROLES = [
  { value: 'lead', label: 'Lead' },
  { value: 'follow', label: 'Follow' },
  { value: 'both', label: 'Both' },
] as const satisfies readonly { value: Role; label: string }[]

/** Shoes: white or black, named for the button (the colours are the palette's). */
const SHOES = PALETTES.shoes.colors.map((c, i) => ({ value: c as string, label: i === 0 ? 'White shoes' : 'Black shoes' }))

const swatches = (part: keyof typeof PALETTES) =>
  PALETTES[part].colors.map((c, i) => ({ value: c as string, label: `${PALETTES[part].label} ${i + 1}`, color: c }))

/** S2. The character maker: role, hair, skin, outfit, pants. Not skippable. */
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
      <ChoiceGroup
        label="Outfit"
        kind="swatch"
        choices={swatches('top')}
        value={look.top}
        onChange={(top) => pick({ top })}
        aside={
          <ChoiceInline
            label="Shoes"
            choices={SHOES}
            value={look.shoes.toLowerCase()}
            onChange={(shoes) => pick({ shoes })}
          />
        }
      />
      <ChoiceGroup
        label="Pants"
        kind="swatch"
        choices={swatches('bottom')}
        value={look.bottom}
        onChange={(bottom) => pick({ bottom })}
        aside={
          <ChoiceInline
            label="Shirt"
            choices={[{ value: false, label: 'Tee' }, { value: true, label: 'Crop top' }]}
            value={look.crop ?? false}
            onChange={(crop) => set({ sprite: crop ? { ...look, crop: true } : (({ crop: _drop, ...rest }) => rest)(look) })}
          />
        }
      />
      <ChainPicker chains={look.chains ?? []} onChange={(chains) => pick({ chains })} />
      <div className="onb-spacer" />
      <div className="onb-actions">
        <Link
          to="/start/move"
          className="btn btn-primary btn-block"
          onClick={() => journey('character_made', { role: d.role, from: d.from })}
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
