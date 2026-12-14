import { useState } from 'react'
import { Link } from 'react-router'
import type { BoardScope } from '../../data/client.ts'
import { useLeaderboard, useMe } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { SpriteBox } from '../../ui/SpriteBox.tsx'

const SCOPES: { scope: BoardScope; label: string }[] = [
  { scope: 'friends', label: 'Friends' },
  { scope: 'scene:dc', label: 'DC' },
  { scope: 'global', label: 'Global' },
]

/** S22. Leaderboards. WS-RANKS builds the podium and share. */
export function Ranks() {
  const [scope, setScope] = useState<BoardScope>('friends')
  const board = useLeaderboard(scope)
  const me = useMe()
  return (
    <Screen name="ranks" title="Ranks" action={<Link to="/share/board" className="btn btn-primary" style={{ minHeight: 44, fontSize: 15, fontFamily: 'var(--font-body)' }}>Share</Link>}>
      <div className="card" role="group" aria-label="Board" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, padding: 4 }}>
        {SCOPES.map((s) => (
          <button key={s.scope} type="button" className="chip" style={{ border: 0, background: scope === s.scope ? undefined : 'transparent' }} aria-pressed={scope === s.scope} onClick={() => setScope(s.scope)}>
            {s.label}
          </button>
        ))}
        <Link to="/ranks/me" className="chip" style={{ border: 0, background: 'transparent' }}>Me</Link>
      </div>
      <p className="muted" style={{ fontSize: 14 }}>Training days in the last 4 weeks. Up to 20 minutes counts each day.</p>
      <Status loading={board.isPending} error={board.error} />
      <ol className="list" data-testid="board">
        {board.data?.rows.map((r, i) => {
          const isMe = r.uid === me.data?.id
          return (
            <li key={r.uid} className="list-row" style={isMe ? { color: 'var(--gold)' } : undefined}>
              <b style={{ width: 20, color: 'var(--muted)' }}>{i + 1}</b>
              <SpriteBox look={r.sprite} size={32} />
              <span className="grow">{isMe ? 'You' : r.displayName}</span>
              <span className="muted" style={{ fontSize: 14 }}>{r.days28} days</span>
            </li>
          )
        })}
      </ol>
    </Screen>
  )
}
