import type { Focus } from '@8bit/shared'
import { useNavigate } from 'react-router'
import { Sprite } from '../../pixel/Sprite.tsx'
import { useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

/**
 * Step 3: what are they here for? It sets the page the app opens on (the map
 * for friends, Train for dancing), changeable later in Settings. "Teach me"
 * also adds four starter drill circuits at the save step.
 */
export function LearnWcs() {
  const [d, set] = useDraft()
  const navigate = useNavigate()
  const choose = (focus: Focus, learn: boolean) => {
    set({ focus, learn })
    journey(learn ? 'learn_yes' : 'learn_no', { focus })
    void navigate('/start/catchphrase')
  }

  return (
    <main className="screen onb" data-testid="screen-start-learn">
      <StepHead step={3} back="/start/move" />
      <h1>What are you here for?</h1>
      <p className="onb-lede">We’ll open the app where you’ll want it. You can change this in Settings.</p>
      <div className="onb-stage" style={{ minHeight: 140 }}>
        <Sprite look={d.sprite} size={3} />
      </div>
      <div className="onb-spacer" />
      <div className="onb-actions">
        <button type="button" className="btn btn-primary btn-block" data-testid="focus-friends" onClick={() => choose('friends', false)}>
          Meme with friends
        </button>
        <button type="button" className="btn btn-block" data-testid="learn-yes" onClick={() => choose('train', true)}>
          Train: teach me West Coast Swing
        </button>
        <button type="button" className="btn btn-block" data-testid="learn-no" onClick={() => choose('train', false)}>
          Train: I already dance
        </button>
      </div>
    </main>
  )
}
