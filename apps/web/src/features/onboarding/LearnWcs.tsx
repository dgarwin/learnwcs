import { useNavigate } from 'react-router'
import { Sprite } from '../../pixel/Sprite.tsx'
import { useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

/** Step 2: do they want to learn West Coast Swing? Yes adds four starter drill circuits at the save step. */
export function LearnWcs() {
  const [d, set] = useDraft()
  const navigate = useNavigate()
  const choose = (learn: boolean) => {
    set({ learn })
    journey(learn ? 'learn_yes' : 'learn_no')
    void navigate('/start/catchphrase')
  }

  return (
    <main className="screen onb" data-testid="screen-start-learn">
      <StepHead step={2} back="/start/dancer" />
      <h1>Want to learn West Coast Swing?</h1>
      <p className="onb-lede">We’ll put four short drill circuits in your library: the beat, your first patterns, footwork and arms. A few minutes each, whenever you like.</p>
      <div className="onb-stage" style={{ minHeight: 160 }}>
        <Sprite look={d.sprite} size={3} />
      </div>
      <div className="onb-spacer" />
      <div className="onb-actions">
        <button type="button" className="btn btn-primary btn-block" data-testid="learn-yes" onClick={() => choose(true)}>
          Yes, teach me
        </button>
        <button type="button" className="btn btn-block" data-testid="learn-no" onClick={() => choose(false)}>
          I already dance
        </button>
      </div>
    </main>
  )
}
