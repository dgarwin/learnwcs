import { Link, Navigate } from 'react-router'
import { useMe } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'
import { DEFAULT_LOOK } from '../../pixel/sprite.ts'
import { Icon, type IconName } from '../../pixel/icons.tsx'
import './welcome.css'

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

// What it does, in order, each with a screenshot from the app (scripts/landing/shots.mjs).
const FEATURES: { id: string; icon: IconName; title: string; text: string; shot: string; alt: string }[] = [
  {
    id: 'organize', icon: 'list', title: 'Organize your drills',
    text: 'Keep every drill in one library: add your own, save your friends’, import a whole class from a sheet, and group them into collections. Tag them, search them, archive what you’re done with.',
    shot: '/landing/organize.webp', alt: 'The library: drills and collections, with tags, how each felt last time, and a search box',
  },
  {
    id: 'practice', icon: 'play', title: 'Do your drills',
    text: 'Pick a few and press start. The drill player takes you through them one by one, with the how-to and any video right there. Rate how each felt, and the hard ones come back sooner.',
    shot: '/landing/practice.webp', alt: 'The drill player: a drill’s how-to, what’s up next, and Mark completed',
  },
  {
    id: 'share', icon: 'people', title: 'Share your drills',
    text: 'Make a drill or collection public and send the link. Discover what other dancers share, and save the best ones; the most saved become Top drills.',
    shot: '/landing/share.webp', alt: 'Discover: the top drills other dancers shared, and how many saved each',
  },
  {
    id: 'progress', icon: 'ranks', title: 'Track your progress',
    text: 'Every day you train goes on your calendar. Leaderboards count days practiced with your friends, locally and worldwide, so you keep each other going.',
    shot: '/landing/progress.webp', alt: 'Leaderboards: you, your friends and dancers near you, by days practiced',
  },
]

/**
 * The front door for visitors with no dancer: what this is and a way in at
 * the top, then what it does, with screenshots, then a second way in.
 */
function Welcome() {
  return (
    <main className="screen welcome" data-testid="screen-welcome">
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
          A social training app for WCS dancers: organize your drills, do them, share them, and see your progress.
        </p>
      </div>
      <Link to="/start" className="btn btn-primary btn-block" style={{ minHeight: 58 }}>Make my dancer</Link>
      <p className="muted" style={{ margin: 0, textAlign: 'center', fontSize: 14 }}>Free. No sign-in needed to start.</p>
      <nav className="welcome-jump" aria-label="What it does">
        {FEATURES.map((f) => <a key={f.id} href={`#${f.id}`}>{f.title.split(' ')[0]}</a>)}
      </nav>
      <div className="welcome-features" data-testid="welcome-points">
        {FEATURES.map((f) => (
          <section key={f.id} id={f.id} className="welcome-feature" aria-labelledby={`${f.id}-title`}>
            <h2 id={`${f.id}-title`} className="row welcome-feature-title">
              <span aria-hidden="true" style={{ color: 'var(--gold)', display: 'flex' }}><Icon name={f.icon} size={24} /></span>
              {f.title}
            </h2>
            <p className="muted welcome-feature-text">{f.text}</p>
            <figure className="welcome-phone">
              <img src={f.shot} alt={f.alt} width={260} height={520} loading="lazy" decoding="async" />
            </figure>
          </section>
        ))}
      </div>
      <section className="welcome-end stack" aria-labelledby="welcome-end-title">
        <h2 id="welcome-end-title" style={{ margin: 0 }}>Ready to practice?</h2>
        <p className="muted" style={{ margin: 0 }}>Make a dancer in about two minutes, pick a few drills to start, and go.</p>
        <Link to="/start" className="btn btn-primary btn-block" style={{ minHeight: 58 }} data-testid="welcome-start-end">Start training: it’s free</Link>
      </section>
      <nav className="lx-links" aria-label="Privacy and terms">
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </nav>
    </main>
  )
}
