import { useState } from 'react'
import type { SpriteLook } from '@8bit/shared'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { Sprite } from '../../pixel/Sprite.tsx'
import { useCircuits, useFriends, useItems, useMe, useUser } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { possessive } from '../content/format.ts'
import { SocialLinks } from './SocialLinks.tsx'
import { StudioEditor } from './StudioEditor.tsx'
import { TheirLibrary } from './TheirLibrary.tsx'
import { StudioContents, StudioRoom } from './StudioRoom.tsx'
import { BlockButton } from '../block/BlockButton.tsx' // WS-LAUNCH
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH
import { ShareAction } from '../../ui/ShareAction.tsx'
import { FriendPractice } from '../library/History.tsx'
import '../training/training.css'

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
  // From a leaderboard: their name and dancer, for when their profile can't be read.
  const navigate = useNavigate()
  const board = useLocation().state as { name?: string; sprite?: SpriteLook } | null

  // ---- WS-LAUNCH: a blocked dancer's studio, sprite and items are hidden ----
  if (!mine && blocked.isBlocked(uid)) {
    return (
      <Screen name="studio" title="Studio hidden" back="/friends">
        <p className="card" data-testid="studio-blocked">You blocked this dancer, so their studio is hidden.</p>
        <Link to="/settings/blocked" className="btn btn-block">Manage blocked people</Link>
      </Screen>
    )
  }
  // ---- end WS-LAUNCH ----

  if (user.isPending) return <Screen name="studio" title="Studio"><Status loading /></Screen>
  if (!u && board?.name) {
    // Someone you saw on a leaderboard: no profile to read (those are friends-only), but their public things are.
    return (
      <Screen name="studio" title={`${possessive(board.name)} studio`} back={() => void navigate(-1)}>
        <p className="muted studio-sub" data-testid="studio-stranger">On the leaderboard. Swap codes to be friends and see their whole studio.</p>
        {board.sprite && <div className="row" style={{ justifyContent: 'center' }}><Sprite look={board.sprite} height={96} pose="dance" /></div>}
        <Status loading={items.isPending} error={items.error} />
        {items.data && <TheirLibrary name={board.name} items={items.data} circuits={circuits.data ?? []} />}
        {me.data && <BlockButton uid={uid} name={board.name} />}
      </Screen>
    )
  }
  if (!u) {
    return (
      <Screen name="studio" title="No studio here" back="/friends">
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
        <StudioEditor me={me.data!} items={items.data ?? []} circuits={circuits.data ?? []} onDone={() => setEditing(false)} />
      </Screen>
    )
  }

  return (
    <Screen
      name="studio"
      title={title}
      back="/friends"
      action={mine ? <ShareAction to="/share/studio" label="Share my studio" /> : undefined}
    >
      <p className="muted studio-sub">{sub}</p>
      <StudioRoom
        label={mine ? 'Your studio' : `${possessive(u.displayName)} studio`}
        room={u.studio.room}
        look={u.sprite}
        move={u.move}
        catchphrase={u.catchphrase}
        items={items.data ?? []}
        circuits={mine ? (circuits.data ?? []) : (circuits.data ?? []).filter((c) => c.published)}
      />
      <SocialLinks links={u.links} name={mine ? 'You' : u.displayName} />
      {mine && (
        <button type="button" className="btn btn-block studio-edit" data-testid="studio-edit" onClick={() => setEditing(true)}>
          Edit my studio
        </button>
      )}
      {!mine && isFriend && <FriendPractice uid={uid} name={u.displayName} titles={new Map((items.data ?? []).map((i) => [i.id, i.title]))} />}
      <Status loading={items.isPending} error={items.error} />
      {items.data && mine && (
        <StudioContents items={items.data} circuits={circuits.data ?? []} mine empty="No drills here yet. Tap Edit my studio to add one." />
      )}
      {/* Someone else's: their public drills and collections, searched and saved like your library. */}
      {items.data && !mine && <TheirLibrary name={u.displayName} items={items.data} circuits={circuits.data ?? []} />}
      {!mine && me.data && <BlockButton uid={uid} name={u.displayName} />}
    </Screen>
  )
}
