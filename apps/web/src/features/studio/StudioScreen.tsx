import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useCircuits, useFriends, useItems, useMe, useUser } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Icon } from '../../pixel/icons.tsx'
import { possessive } from '../content/format.ts'
import { StudioEditor } from './StudioEditor.tsx'
import { StudioContents, StudioRoom } from './StudioRoom.tsx'
import { BlockButton } from '../block/BlockButton.tsx' // WS-LAUNCH
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH

/** /s/:uid (S6). Anyone's studio, or yours, with an editor for your own. */
export function StudioScreen() {
  const { uid = '' } = useParams()
  const me = useMe()
  const user = useUser(uid)
  const friends = useFriends()
  const items = useItems({ kind: 'user', id: uid })
  const circuits = useCircuits({ kind: 'user', id: uid })
  const [editing, setEditing] = useState(false)
  const mine = !!me.data && me.data.id === uid
  const u = user.data
  const blocked = useBlocked() // WS-LAUNCH

  // ---- WS-LAUNCH: a blocked dancer's studio, sprite and items are hidden ----
  if (!mine && blocked.isBlocked(uid)) {
    return (
      <Screen name="studio" title="Studio hidden" back="/map">
        <p className="card" data-testid="studio-blocked">You blocked this dancer, so their studio is hidden.</p>
        <Link to="/settings/blocked" className="btn btn-block">Manage blocked people</Link>
      </Screen>
    )
  }
  // ---- end WS-LAUNCH ----

  if (user.isPending) return <Screen name="studio" title="Studio"><Status loading /></Screen>
  if (!u) {
    return (
      <Screen name="studio" title="No studio here" back="/map">
        <Status error={user.error} />
        <p className="muted">This studio isn’t in your world yet. Swap codes with them to visit.</p>
      </Screen>
    )
  }

  const scene = u.homeScene.toUpperCase()
  const isFriend = friends.data?.some((f) => f.id === uid)
  const sub = mine ? `@${u.handle} · ${scene}` : isFriend ? `Friend · ${scene}` : `@${u.handle} · ${scene}`
  const title = mine ? 'Your studio' : `${possessive(u.displayName)} studio`

  if (mine && editing) {
    return (
      <Screen name="studio" title="Edit your studio" back={`/s/${uid}`}>
        <StudioEditor me={me.data!} items={items.data ?? []} onDone={() => setEditing(false)} />
      </Screen>
    )
  }

  return (
    <Screen
      name="studio"
      title={title}
      back="/map"
      action={mine ? (
        <div className="row" style={{ gap: 6 }}>
          <Link to="/scan" className="btn btn-icon" aria-label="Scan · My card" data-testid="studio-scan"><Icon name="qr" size={18} /></Link>
          <Link to="/settings" className="btn btn-icon" aria-label="Settings" data-testid="studio-settings"><Icon name="list" size={18} /></Link>
        </div>
      ) : undefined}
    >
      {mine ? (
        <div className="row studio-sub-row">
          <p className="muted studio-sub grow">{sub}</p>
          <button type="button" className="btn studio-edit" onClick={() => setEditing(true)}>Edit</button>
        </div>
      ) : (
        <p className="muted studio-sub">{sub}</p>
      )}
      <StudioRoom
        label={mine ? 'Your studio' : `${possessive(u.displayName)} studio`}
        room={u.studio.room}
        look={u.sprite}
        catchphrase={u.catchphrase}
        items={items.data ?? []}
      />
      <Status loading={items.isPending} error={items.error} />
      {items.data && (
        <StudioContents
          items={items.data}
          circuits={circuits.data ?? []}
          mine={mine}
          addHref={mine ? '/library/add' : undefined}
          empty={mine ? 'Nothing shared yet. Tap + to add a video, a song or a few words.' : 'Nothing shared here yet.'}
        />
      )}
      {mine && (
        <div className="stack">
          <Link to="/share/studio" className="btn btn-primary btn-block">Share my studio</Link>
        </div>
      )}
      {!mine && me.data && <BlockButton uid={uid} name={u.displayName} />}
    </Screen>
  )
}
