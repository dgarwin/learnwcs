import { useState } from 'react'
import { Link } from 'react-router'
import { useDueDrills, useItems, useMe, useNearby, useSinceLastTime } from '../../data/hooks.ts'
import { StudioRoom } from '../studio/StudioRoom.tsx'
import { Icon } from '../../pixel/icons.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'
import { DEFAULT_LOOK } from '../../pixel/sprite.ts'
import { cardNudgeDone, showCardNudge } from './cardNudge.ts'
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH
import '../block/block.css' // WS-LAUNCH

/** S9. Home: your studio, "Since last time", and three equal choices (J5). Nothing here nags. */
export function Home() {
  const me = useMe()
  const feed = useSinceLastTime()
  const due = useDueDrills(60)
  const nearby = useNearby()
  const blocked = useBlocked() // WS-LAUNCH: blocked people's news is hidden
  const myItems = useItems({ kind: 'user', id: me.data?.id ?? '' })

  if (me.isPending) return <Screen name="home" title="What do you feel like doing?"><Status loading /></Screen>
  const user = me.data
  if (!user) return <Welcome />

  const drills = due.data?.length ?? 0
  const people = nearby.data?.on ? blocked.visible(nearby.data.people, (p) => p.uid).length : 0
  const feedList = feed.data && blocked.visible(feed.data, (e) => (e.who.ref.kind === 'user' ? e.who.ref.id : null))

  return (
    <main className="screen" data-testid="screen-home">
      <div className="screen-head">
        <span style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 26 }}>Hi, {user.displayName}</span>
        <div className="row" style={{ gap: 6 }}>
          <Link to="/scan" className="btn" style={{ fontSize: 14 }}>
            <Icon name="qr" size={18} />
            Scan · My card
          </Link>
          {/* WS-LAUNCH: settings (reminders, blocked, privacy, terms, account) */}
          <Link to="/settings" className="btn btn-icon" aria-label="Settings" data-testid="home-settings">
            <Icon name="list" size={18} />
          </Link>
        </div>
      </div>

      <StudioRoom
        label="Your studio"
        href={`/s/${user.id}`}
        room={user.studio.room}
        look={user.sprite}
        catchphrase={user.catchphrase}
        items={myItems.data ?? []}
      />

      <CardNudge />

      {!(feedList && feedList.length === 0) && (
      <section className="card stack home-news" style={{ gap: 2 }} aria-labelledby="since-last-time">
        <h2 id="since-last-time" className="label" style={{ fontFamily: 'var(--font-body)' }}>Since last time</h2>
        <Status loading={feed.isPending} error={feed.error} />
        <ul className="stack" style={{ gap: 0 }} data-testid="since-last-time">
          {feedList?.slice(0, 2).map((e) => (
            <li key={e.id}>
              <Link to={e.href} className="row" style={{ minHeight: 44, color: 'var(--chalk)', textDecoration: 'none', fontSize: 15 }}>
                <span><b style={{ color: 'var(--teal)' }}>{e.who.name}</b> {e.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      )}

      <h1 className="sr-only">What do you feel like doing?</h1>
      <nav aria-label="Choices" className="choices-grid" data-testid="home-choices">
        <Link to="/train" className="choice-tile">
          <Icon name="train" size={28} color="var(--coral)" />
          <b>Do drills</b>
          {drills > 0 && <small>{drills} ready</small>}
        </Link>
        <Link to="/find" className="choice-tile">
          <Icon name="people" size={28} color="var(--teal)" />
          <b>Find others</b>
          {people > 0 && <small>{people} nearby</small>}
        </Link>
        <Link to={`/s/${user.id}`} className="choice-tile">
          <Icon name="sparkle" size={28} color="var(--gold)" />
          <b>Enhance your world</b>
        </Link>
      </nav>
    </main>
  )
}

/**
 * A one-time nudge for a new player who hasn't opened their dance card yet
 * (the tour can end on the inviter's video instead). Gone once the card is
 * opened or shared, or with "Not now". Never comes back.
 */
function CardNudge() {
  const [shown, setShown] = useState(showCardNudge)
  if (!shown) return null
  return (
    <section className="card card-nudge stack" style={{ gap: 8, border: '2px solid var(--gold)' }} aria-labelledby="card-nudge-title" data-testid="card-nudge">
      <h2 id="card-nudge-title" style={{ fontSize: 18 }}>Your dance card is ready</h2>
      <p className="muted" style={{ fontSize: 15 }}>Whenever you like: anyone who scans it can add you, and gets their own dancer too.</p>
      <div className="row" style={{ gap: 8 }}>
        <Link to="/share/card" className="btn btn-primary grow" onClick={cardNudgeDone}>See my card</Link>
        <button
          type="button"
          className="btn"
          onClick={() => {
            cardNudgeDone()
            setShown(false)
          }}
        >
          Not now
        </button>
      </div>
    </section>
  )
}

const POINTS: [string, string][] = [
  ['Meet dancers for real', 'Scan a friend’s QR card at a social and they join your world.'],
  ['Practice a little', 'Short drills that come back when you’re ready for them. Never forced.'],
  ['Visit studios', 'Share videos, songs and notes, and see what your friends are working on.'],
]

/** The front door for visitors with no dancer: what this is, then make a dancer or log in. */
function Welcome() {
  return (
    <main className="screen" data-testid="screen-welcome">
      <div className="screen-head">
        <span style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 22 }}>8 BIT WCS</span>
        <Link to="/login" className="btn" style={{ fontSize: 14 }}>Log in</Link>
      </div>
      <div className="stage pixelated">
        <div className="stage-sprite" style={{ display: 'flex', gap: 24 }}>
          <Sprite look={DEFAULT_LOOK} pose="dance" size={3} />
          <Sprite look={{ ...DEFAULT_LOOK, hair: '#1c1c22', top: '#3ec7b0', hairLong: true }} pose="dance" size={3} flip />
        </div>
        <div className="bubble">Wanna dance?</div>
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <h1 style={{ margin: 0 }}>A tiny pixel world for West Coast Swing</h1>
        <p className="muted" style={{ fontSize: 17, lineHeight: 1.45, margin: 0 }}>
          Make a dancer, meet friends at socials, and practice a little between dances.
        </p>
      </div>
      <ul className="stack" style={{ gap: 10, listStyle: 'none', padding: 0, margin: 0 }} data-testid="welcome-points">
        {POINTS.map(([title, text]) => (
          <li key={title} className="card" style={{ padding: '10px 12px' }}>
            <b>{title}</b>
            <div className="muted" style={{ fontSize: 15 }}>{text}</div>
          </li>
        ))}
      </ul>
      <div className="stack" style={{ gap: 10 }}>
        <Link to="/start" className="btn btn-primary btn-block" style={{ minHeight: 58 }}>Make my dancer</Link>
        <Link to="/login" className="btn btn-block">I already have a dancer · Log in</Link>
      </div>
      <nav className="lx-links" aria-label="Privacy and terms">
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </nav>
    </main>
  )
}
