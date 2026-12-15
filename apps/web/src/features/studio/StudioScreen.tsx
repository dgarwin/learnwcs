import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useCircuits, useFriends, useItems, useMe, useUser } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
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
      action={mine ? <button type="button" className="btn" onClick={() => setEditing(true)}>Edit</button> : undefined}
    >
      <p className="muted studio-sub">{sub}</p>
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
          empty={mine ? 'Nothing shared yet. Add a video, a song or a few words.' : 'Nothing shared here yet.'}
        />
      )}
      {mine && (
        <div className="stack">
          <Link to="/library/add" className="btn btn-primary btn-block">Add something to share</Link>
          <Link to="/circuits/new" className="btn btn-block">Build a circuit</Link>
          <Link to="/share/studio" className="btn btn-block">Share my studio</Link>
        </div>
      )}
      {!mine && me.data && <BlockButton uid={uid} name={u.displayName} />}
    </Screen>
  )
}
