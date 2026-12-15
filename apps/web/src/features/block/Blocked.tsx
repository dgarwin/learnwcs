// WS-LAUNCH: /settings/blocked. Everyone you blocked, with Unblock. Unblocking
// doesn't make you friends again: swap codes if you'd like that.
import { Sprite } from '../../pixel/Sprite.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useBlockedList, useUnblock } from './hooks.ts'
import '../social/social.css'
import './block.css'

export function Blocked() {
  const list = useBlockedList()
  const unblock = useUnblock()
  const people = list.data ?? []
  return (
    <Screen name="blocked" title="Blocked" back="/settings">
      <p className="muted">People you block can’t see your studio or dancer, and can’t add or poke you. They aren’t told.</p>
      <Status loading={list.isPending} error={list.error} />
      {list.data && people.length === 0 && <p className="card" data-testid="blocked-empty">No one is blocked. All clear.</p>}
      {people.length > 0 && (
        <ul className="list" data-testid="blocked-list">
          {people.map((p) => (
            <li key={p.uid} className="list-row" data-testid={`blocked-${p.handle || p.uid}`}>
              <Sprite look={p.sprite} height={44} />
              <span className="grow person-text">
                <b>{p.displayName}</b>
                {p.handle && <span className="muted">@{p.handle}</span>}
              </span>
              <button
                type="button"
                className="btn-small"
                aria-label={`Unblock ${p.displayName}`}
                disabled={unblock.isPending && unblock.variables === p.uid}
                onClick={() => unblock.mutate(p.uid)}
              >
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}
      {unblock.isSuccess && (
        <p className="muted" role="status">Unblocked. If you’d like to be friends again, swap codes next time you meet.</p>
      )}
    </Screen>
  )
}
