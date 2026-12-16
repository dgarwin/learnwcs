import { Link, Navigate } from 'react-router'
import { useMe } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'
import { DEFAULT_LOOK } from '../../pixel/sprite.ts'

/**
 * "/": there is no Home screen. A signed-in dancer goes straight to the map
 * (or to Train, if they said they're here to train); a visitor with no dancer gets the front door.
 */
export function Home() {
  const me = useMe()
  if (me.isPending) return <Screen name="home" title="8 Bit WCS"><Status loading /></Screen>
  if (!me.data) return <Welcome />
  return <Navigate to={me.data.focus === 'train' ? '/train' : '/map'} replace />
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
