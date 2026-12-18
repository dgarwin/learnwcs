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
  ['Express yourself', 'Share videos, songs and notes, and decorate your digital avatar.'],
]

/** The front door for visitors with no dancer: what this is, then make a dancer or log in. */
function Welcome() {
  return (
    <main className="screen" data-testid="screen-welcome">
      <div className="screen-head">
        <span style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 22 }}>8 BIT WCS</span>
        <Link to="/login" className="btn" style={{ fontSize: 14 }}>Log in</Link>
      </div>
      <div className="stage pixelated" style={{ height: 160 }}>
        <div className="stage-sprite" style={{ display: 'flex', gap: 24 }}>
          <Sprite look={DEFAULT_LOOK} pose="dance" size={3} />
          <Sprite look={{ ...DEFAULT_LOOK, hair: '#1c1c22', top: '#3ec7b0', hairLong: true }} pose="dance" size={3} flip />
        </div>
        <div className="bubble" style={{ top: 10 }}>Wanna dance?</div>
      </div>
      <h1 style={{ margin: 0, fontSize: 26 }}>A tiny pixel world for West Coast Swing</h1>
      <ul className="stack" style={{ gap: 8, listStyle: 'none', padding: 0, margin: 0 }} data-testid="welcome-points">
        {POINTS.map(([title, text]) => (
          <li key={title} style={{ fontSize: 15, lineHeight: 1.35 }}>
            <b>{title}.</b> <span className="muted">{text}</span>
          </li>
        ))}
      </ul>
      <div style={{ flexGrow: 1 }} />
      <Link to="/start" className="btn btn-primary btn-block" style={{ minHeight: 58 }}>Make my dancer</Link>
      <nav className="lx-links" aria-label="Privacy and terms">
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </nav>
    </main>
  )
}
