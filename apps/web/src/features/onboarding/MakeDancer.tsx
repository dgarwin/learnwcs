import { DANCE_MOVES, MOVES } from '../../pixel/moves.ts'
import { MovingSprite } from '../../pixel/MovingSprite.tsx'
import { useNavigate } from 'react-router'
import { ChainPicker } from '../studio/ChainPicker.tsx'
import { useDraft } from './draft.ts'
import { PALETTES, swatches } from '../studio/look.ts'
import type { SpriteLook } from '@8bit/shared'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

/**
 * S2. Make your dancer: hair length, a tee or crop top, chains and your
 * move (what they dance in your studio). Not skippable. Everything else (colours, the room, a catchphrase,
 * your move) starts the same for everyone and is changed later in Edit my
 * studio.
 */
export function MakeDancer({ back }: { back?: string }) {
  const [d, set] = useDraft()
  const look = d.sprite
  const pick = (patch: Partial<typeof look>) => set({ sprite: { ...look, ...patch } })
  const navigate = useNavigate()
  const move = d.move ?? 'floss'

  return (
    <main className="screen onb onb-maker" data-testid="screen-start-dancer">
      <StepHead step={1} back={back} />
      <div className="onb-maker-head">
        <h1>Make your dancer</h1>
        <div className="onb-stage onb-maker-stage">
          <span data-testid="maker-sprite"><MovingSprite look={look} move={move} size={3} aria-label="Your dancer" /></span>
        </div>
      </div>
      <div className="onb-group-row">
        <span className="onb-group-label">Hair</span>
        <ChoiceInline
          label="Hair length"
          choices={[{ value: 'bald', label: 'Bald' }, { value: 'short', label: 'Short' }, { value: 'long', label: 'Long' }] as const}
          value={hairOf(look)}
          onChange={(h) => set({ sprite: withHair(look, h) })}
        />
      </div>
      <div className="onb-group-row">
        <span className="onb-group-label">Colours</span>
        <div className="onb-seg" role="group" aria-label="Colours">
          <ColourCycle part="skin" look={look} onPick={(skin) => pick({ skin })} />
          {!look.bald && <ColourCycle part="hair" look={look} onPick={(hair) => pick({ hair })} />}
        </div>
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
      <div className="onb-group">
        <span className="onb-group-label" id="choice-move">Your move</span>
        <div className="onb-levels" role="group" aria-labelledby="choice-move" data-choice="Your move">
          {DANCE_MOVES.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={move === m} onClick={() => set({ move: m })} data-testid={`maker-move-${m}`}>{MOVES[m].label}</button>
          ))}
        </div>
      </div>
      <p className="onb-note" data-testid="maker-later">You can further customize your character in your settings later.</p>
      <div className="onb-spacer" />
      <div className="onb-actions">
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => {
            journey('character_made', { role: d.role, from: d.from, level: d.level ?? 'social', experience: d.experience ?? 'unsaid' })
            void navigate('/start/drills')
          }}
        >
          Next
        </button>
      </div>
    </main>
  )
}

type Hair = 'bald' | 'short' | 'long'
const hairOf = (l: SpriteLook): Hair => (l.bald ? 'bald' : l.hairLong ? 'long' : 'short')
function withHair(l: SpriteLook, h: Hair): SpriteLook {
  const { bald: _drop, ...rest } = l
  return h === 'bald' ? { ...rest, hairLong: false, bald: true } : { ...rest, hairLong: h === 'long' }
}

/** Skin tone or hair colour in one button: each tap is the next colour (the room is tight on a small phone). */
function ColourCycle({ part, look, onPick }: { part: 'skin' | 'hair'; look: SpriteLook; onPick: (c: string) => void }) {
  const list = swatches(part, look[part])
  const at = Math.max(0, list.findIndex((c) => c.toLowerCase() === look[part].toLowerCase()))
  const label = part === 'skin' ? 'Skin' : 'Hair'
  return (
    <button type="button" className="chip onb-colour" onClick={() => onPick(list[(at + 1) % list.length])}
      aria-label={`${PALETTES[part].label} ${at + 1} of ${list.length}, tap to change`} data-testid={`maker-${part}`}>
      <span className="onb-colour-dot" style={{ background: look[part] }} aria-hidden="true" />
      {label}
    </button>
  )
}

/** A small choice beside a group's label (hair length, shoes). */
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
