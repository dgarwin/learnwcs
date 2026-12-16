import { Link } from 'react-router'
import { DANCE_MOVES, MOVES } from '../../pixel/moves.ts'
import { MovingSprite } from '../../pixel/MovingSprite.tsx'
import { useDraft } from './draft.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

/** Step 2: the dancer's move, the one visitors see them doing in their studio. */
export function PickMove() {
  const [d, set] = useDraft()
  const move = d.move ?? 'floss'
  return (
    <main className="screen onb" data-testid="screen-start-move">
      <StepHead step={2} back="/start/dancer" />
      <h1>Pick your move</h1>
      <p className="onb-lede">It’s what people see you doing when they visit your studio.</p>
      <div className="onb-stage" style={{ minHeight: 150 }}>
        <MovingSprite look={d.sprite} move={move} size={4} aria-label={`Your dancer doing the ${MOVES[move].label}`} />
      </div>
      <div className="onb-moves" role="group" aria-label="Moves" data-choice="Moves">
        {DANCE_MOVES.map((m) => (
          <button
            key={m}
            type="button"
            className="onb-tile onb-move"
            aria-pressed={m === move}
            data-testid={`move-${m}`}
            onClick={() => set({ move: m })}
          >
            <MovingSprite look={d.sprite} move={m} size={2} />
            <span className="onb-tile-name">{MOVES[m].label}</span>
          </button>
        ))}
      </div>
      <div className="onb-spacer" />
      <div className="onb-actions">
        <Link to="/start/learn" className="btn btn-primary btn-block" data-testid="move-next" onClick={() => journey('move_picked', { move })}>
          Next
        </Link>
      </div>
    </main>
  )
}
