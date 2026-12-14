import { Link } from 'react-router'
import { useFriends, useNearby, useSinceLastTime } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { SpriteBox } from '../../ui/SpriteBox.tsx'

/** S12. Find others: nearby, tonight, new. WS-SOCIAL builds the nearby toggle and tabs. */
export function FindOthers() {
  const nearby = useNearby()
  const friends = useFriends()
  const feed = useSinceLastTime()
  return (
    <Screen name="find" title="Find others">
      <section className="card stack">
        <h2>Share my studio nearby</h2>
        <p className="muted">
          {nearby.data?.on ? `On · ${nearby.data.people.length} people nearby` : 'Off. Turn it on at a dance to see who’s around.'}
        </p>
      </section>
      <h2>New in your world</h2>
      <Status loading={feed.isPending} error={feed.error} />
      <ul className="list">
        {feed.data?.map((e) => (
          <li key={e.id}>
            <Link to={e.href} className="list-row">
              <SpriteBox look={e.who.sprite} size={36} />
              <span className="grow"><b>{e.who.name}</b> {e.text}</span>
            </Link>
          </li>
        ))}
      </ul>
      <h2>Friends</h2>
      <Status loading={friends.isPending} error={friends.error} />
      <ul className="list" data-testid="friends-list">
        {friends.data?.map((f) => (
          <li key={f.id}>
            <Link to={`/s/${f.id}`} className="list-row">
              <SpriteBox look={f.sprite} size={36} />
              <span className="stack grow" style={{ gap: 0 }}>
                <b>{f.displayName}</b>
                <span className="muted" style={{ fontSize: 14 }}>“{f.catchphrase}”</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Screen>
  )
}
