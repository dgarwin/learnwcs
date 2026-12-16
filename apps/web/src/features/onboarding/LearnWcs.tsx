import { WSDC_LEVELS, type DancerLevel, type Focus } from '@8bit/shared'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Sprite } from '../../pixel/Sprite.tsx'
import { useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

/**
 * Step 3: what are they here for? It sets the page the app opens on (the map
 * for friends, Train for dancing), changeable later in Settings. Training,
 * they say whether they dance socially or compete (and at which WSDC level),
 * which picks the circuit they start with. "Teach me" adds the Learn WCS
 * circuits at the save step.
 */
export function LearnWcs() {
  const [d, set] = useDraft()
  const navigate = useNavigate()
  const [stage, setStage] = useState<'focus' | 'kind' | 'level'>('focus')
  const next = () => void navigate('/start/catchphrase')

  const choose = (focus: Focus, learn: boolean) => {
    set({ focus, learn })
    journey(learn ? 'learn_yes' : 'learn_no', { focus })
    if (focus === 'train' && !learn) setStage('kind')
    else {
      set({ level: undefined })
      next()
    }
  }
  const pickLevel = (level: DancerLevel) => {
    set({ level })
    next()
  }

  const title = stage === 'focus' ? 'What are you here for?' : stage === 'kind' ? 'How do you dance?' : 'Your WSDC level'
  const lede =
    stage === 'focus'
      ? 'We’ll open the app where you’ll want it. You can change this in Settings.'
      : stage === 'kind'
        ? 'We’ll start you off with a circuit that fits.'
        : 'Your current level. We’ll start you off with drills for it.'
  const back = stage === 'focus' ? '/start/move' : () => setStage(stage === 'level' ? 'kind' : 'focus')

  return (
    <main className="screen onb" data-testid="screen-start-learn">
      <StepHead step={3} back={back} />
      <h1>{title}</h1>
      <p className="onb-lede">{lede}</p>
      {stage !== 'level' && (
        <div className="onb-stage" style={{ minHeight: 140 }}>
          <Sprite look={d.sprite} size={3} />
        </div>
      )}
      <div className="onb-spacer" />
      <div className="onb-actions">
        {stage === 'focus' && (
          <>
            <button type="button" className="btn btn-primary btn-block" data-testid="focus-friends" onClick={() => choose('friends', false)}>
              Meme with friends
            </button>
            <button type="button" className="btn btn-block" data-testid="learn-yes" onClick={() => choose('train', true)}>
              Train: teach me West Coast Swing
            </button>
            <button type="button" className="btn btn-block" data-testid="learn-no" onClick={() => choose('train', false)}>
              Train: I already dance
            </button>
          </>
        )}
        {stage === 'kind' && (
          <>
            <button type="button" className="btn btn-primary btn-block" data-testid="kind-social" onClick={() => pickLevel('social')}>
              Social dancer
            </button>
            <button type="button" className="btn btn-block" data-testid="kind-competitor" onClick={() => setStage('level')}>
              Competitor
            </button>
          </>
        )}
        {stage === 'level' && (
          <div className="onb-levels" role="group" aria-label="WSDC level" data-choice="WSDC level">
            {WSDC_LEVELS.map((l) => (
              <button key={l.id} type="button" className="btn btn-block" data-testid={`level-${l.id}`} onClick={() => pickLevel(l.id)}>
                {l.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

