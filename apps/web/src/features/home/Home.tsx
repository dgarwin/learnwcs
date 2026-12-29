import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { BrandMark } from '../../ui/AppMenu.tsx'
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

// What it does, in order, each with a short clip of the app in use (scripts/landing/clips.mjs).
const FEATURES: { id: string; icon: IconName; title: string; points: [string, string, string]; shot: string; alt: string }[] = [
  {
    id: 'train', icon: 'play', title: 'Train your drills',
    points: ['All your drills in one place, no more hunting for drills and videos!', 'Refined training UI to give you everything you want all in one place.', 'Anki-based smart drills to make high impact training sessions easy.'],
    shot: '/landing/practice.webp', alt: 'The drill player: a drill’s how-to, what’s up next, and Mark completed',
  },
  {
    id: 'progress', icon: 'ranks', title: 'Track your progress',
    points: ['Never forget what you did, and how hard it was.', 'See your growth day by day, week by week.', 'Stay motivated by striving to reach the top of the leaderboard.'],
    shot: '/landing/progress.webp', alt: 'Leaderboards: you, your friends and dancers near you, by days practiced',
  },
  {
    id: 'share', icon: 'people', title: 'Share your drills',
    points: ['Share your drills with partners, friends and students.', 'Discover popular drills from around the world.', 'Build your library from the best of the best.'],
    shot: '/landing/share.webp', alt: 'Discover: the top drills other dancers shared, and how many saved each',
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
        <span className="row" style={{ gap: 8, alignItems: 'center' }}>
          <BrandMark size={28} />
          <span style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 22 }}>WCS TRAINER</span>
        </span>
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
          A social training app for WCS dancers: train your drills, track your progress, and share what works.
        </p>
      </div>
      <Link to="/start" className="btn btn-primary btn-block" style={{ minHeight: 58 }}>Make my dancer</Link>
      <p className="muted" style={{ margin: 0, textAlign: 'center', fontSize: 14 }} data-testid="welcome-free">Free forever. Open Source. No account needed*.</p>
      <p className="muted" style={{ margin: 0, textAlign: 'center', fontSize: 12 }} data-testid="welcome-guest-note">*Data is deleted after 7 days of inactivity for users without an account.</p>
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
            <ul className="muted welcome-feature-text welcome-points">
              {f.points.map((t) => <li key={t}>{t}</li>)}
            </ul>
            <figure className="welcome-phone">
              <FeatureClip still={f.shot} alt={f.alt} />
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

/**
 * A clip of the app in use (the .mp4 beside the still). The still shows first
 * and loads lazily; the clip only loads and plays once it's on screen, so the
 * page opens as fast as before. With reduced motion, the still stays.
 */
function FeatureClip({ still, alt }: { still: string; alt: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [play, setPlay] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        setPlay(true)
        io.disconnect()
      }
    }, { rootMargin: '200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={box} className="welcome-clip">
      <img src={still} alt={alt} width={260} height={520} loading="lazy" decoding="async" />
      {play && <video src={still.replace(/\.webp$/, '.mp4')} poster={still} width={260} height={520} autoPlay muted loop playsInline aria-hidden="true" data-testid="welcome-clip" />}
    </div>
  )
}
