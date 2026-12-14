import { Link, useParams } from 'react-router'
import { useCircuits, useItems, useMe, useUser } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { SpriteBox } from '../../ui/SpriteBox.tsx'

/** /s/:uid. Anyone's studio, or yours. WS-STUDIO builds the real room and hotspots. */
export function StudioScreen() {
  const { uid = '' } = useParams()
  const me = useMe()
  const user = useUser(uid)
  const items = useItems({ kind: 'user', id: uid })
  const circuits = useCircuits({ kind: 'user', id: uid })
  const mine = me.data?.id === uid
  const u = user.data

  if (user.isPending) return <Screen name="studio" title="Studio"><Status loading /></Screen>
  if (!u) {
    return (
      <Screen name="studio" title="No studio here" back="/map">
        <Status error={user.error} />
        <p className="muted">This studio isn’t in your world yet.</p>
      </Screen>
    )
  }

  return (
    <Screen name="studio" title={mine ? 'Your studio' : `${u.displayName}’s studio`} back="/map">
      <div className="stage pixelated">
        <div className="stage-sprite"><SpriteBox look={u.sprite} size={96} /></div>
        {u.catchphrase && <div className="bubble">{u.catchphrase}</div>}
      </div>
      <h2>In the studio</h2>
      <Status loading={items.isPending} error={items.error} />
      <ul className="list" data-testid="studio-items">
        {items.data?.filter((i) => i.inStudio).map((i) => (
          <li key={i.id} className="list-row">
            <span className="grow">{i.title}</span>
            <span className="muted" style={{ fontSize: 14 }}>{i.type}</span>
          </li>
        ))}
        {items.data?.length === 0 && <li className="list-row muted">Nothing shared yet.</li>}
      </ul>
      {!!circuits.data?.length && (
        <>
          <h2>Circuits</h2>
          <ul className="list">
            {circuits.data.map((c) => (
              <li key={c.id} className="list-row">
                <span className="grow">{c.name}</span>
                <span className="muted" style={{ fontSize: 14 }}>{Math.round(c.totalSec / 60)} min</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {mine && (
        <div className="stack">
          <Link to="/library/add" className="btn btn-primary btn-block">Add something to share</Link>
          <Link to="/circuits/new" className="btn btn-block">Build a circuit</Link>
          <Link to="/share/studio" className="btn btn-block">Share my studio</Link>
        </div>
      )}
    </Screen>
  )
}
