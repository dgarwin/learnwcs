import { useNavigate } from 'react-router'
import { Sprite } from '../../pixel/Sprite.tsx'
import { MAX_CATCHPHRASE } from '../studio/look.ts'
import { useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { ChoiceGroup, StepHead } from './parts.tsx'
import { CATCHPHRASE_PRESETS } from './steps.ts'

/** S3. One line your dancer says, typed or borrowed. Skippable. */
export function Catchphrase() {
  const [d, set] = useDraft()
  const navigate = useNavigate()
  const next = '/start/studio'
  const phrase = d.catchphrase

  return (
    <main className="screen onb" data-testid="screen-start-catchphrase">
      <StepHead step={2} back="/start/dancer" />
      <h1>Your catchphrase</h1>
      <p className="onb-lede">You say it every time someone visits you. The sillier, the better.</p>
      <div className="onb-stage" style={{ minHeight: 200 }}>
        <p className="onb-says" aria-live="polite" data-testid="catchphrase-preview">{phrase || '…'}</p>
        <Sprite look={d.sprite} size={3} />
      </div>
      <label className="field">
        <span className="onb-group-label">Write your own</span>
        <input
          className="input"
          maxLength={MAX_CATCHPHRASE}
          value={phrase}
          onChange={(e) => set({ catchphrase: e.target.value.slice(0, MAX_CATCHPHRASE) })}
          placeholder="Say something"
          aria-describedby="catchphrase-count"
        />
        <span className="onb-counter" id="catchphrase-count">{phrase.length} / {MAX_CATCHPHRASE}</span>
      </label>
      <ChoiceGroup
        label="Or borrow one"
        className="onb-presets"
        choices={CATCHPHRASE_PRESETS.map((p) => ({ value: p, label: p }))}
        value={phrase}
        onChange={(catchphrase) => set({ catchphrase })}
      />
      <div className="onb-spacer" />
      <div className="onb-actions">
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => {
            journey(phrase.trim() ? 'catchphrase_set' : 'catchphrase_skipped', { preset: CATCHPHRASE_PRESETS.includes(phrase), length: phrase.length })
            void navigate(next)
          }}
        >
          Next
        </button>
        <button
          type="button"
          className="btn btn-block onb-skip"
          onClick={() => {
            set({ catchphrase: '' })
            journey('catchphrase_skipped')
            void navigate(next)
          }}
        >
          Skip for now
        </button>
      </div>
    </main>
  )
}
