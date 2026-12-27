import { Link, Navigate } from 'react-router'
import { useMe } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'
import { DEFAULT_LOOK } from '../../pixel/sprite.ts'
import { Icon, type IconName } from '../../pixel/icons.tsx'

/**
 * "/": there is no Home screen. A signed-in dancer goes straight to Train,
 * whatever they said they're here for; a visitor with no dancer gets the front door.
 */
export function Home() {
  const me = useMe()
  if (me.isPending) return <Screen name="home" title="WCS Trainer"><Status loading /></Screen>
  if (!me.data) return <Welcome />
  return <Navigate to="/train" replace />
}

// What it is, in order: training, with friends, counted together, met in real life.
const POINTS: [IconName, string, string][] = [
  ['train', 'A few minutes a day', 'Short drills that come back when you’re ready for them.'],
  ['people', 'With your dance friends', 'Share drills, save theirs, see who’s practicing.'],
  ['ranks', 'Keep each other going', 'Leaderboards count the days you practice.'],
  ['qr', 'Meet at socials', 'Scan a dancer’s card to add them as a friend.'],
]

/** The front door for visitors with no dancer: what this is, then make a dancer or log in. */
function Welcome() {
  return (
    <main className="screen" data-testid="screen-welcome">
      <div className="screen-head">
        <span style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 22 }}>WCS TRAINER</span>
        <Link to="/login" className="btn" style={{ fontSize: 14 }}>Log in</Link>
      </div>
      <div className="stage pixelated" style={{ height: 150, flex: 'none' }}>
        <div className="stage-sprite" style={{ display: 'flex', gap: 24 }}>
          <Sprite look={DEFAULT_LOOK} pose="dance" size={3} />
          <Sprite look={{ ...DEFAULT_LOOK, hair: '#1c1c22', top: '#3ec7b0', hairLong: true }} pose="dance" size={3} flip />
        </div>
        <div className="bubble" style={{ top: 8, left: 'calc(50% + 24px)' }}>Practice?</div>
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <h1 style={{ margin: 0, fontSize: 26 }}>Practice West Coast Swing with your friends</h1>
        <p className="muted" style={{ margin: 0, fontSize: 16, lineHeight: 1.4 }} data-testid="welcome-lede">
          A social training app for WCS dancers: short drills, done together.
        </p>
      </div>
      <ul className="stack" style={{ gap: 10, listStyle: 'none', padding: 0, margin: 0 }} data-testid="welcome-points">
        {POINTS.map(([icon, title, text]) => (
          <li key={title} className="row" style={{ gap: 12, alignItems: 'flex-start', fontSize: 15, lineHeight: 1.35 }}>
            <span style={{ flex: 'none', marginTop: 2, color: 'var(--gold)' }}><Icon name={icon} size={24} /></span>
            <span><b>{title}.</b> <span className="muted">{text}</span></span>
          </li>
        ))}
      </ul>
      <div style={{ flexGrow: 1 }} />
      <Link to="/start" className="btn btn-primary btn-block" style={{ minHeight: 58 }}>Make my dancer</Link>
      <p className="muted" style={{ margin: 0, textAlign: 'center', fontSize: 14 }}>Free. No sign-in needed to start.</p>
      <nav className="lx-links" aria-label="Privacy and terms">
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </nav>
    </main>
  )
}
