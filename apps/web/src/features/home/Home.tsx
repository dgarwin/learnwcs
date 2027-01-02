import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { BrandMark } from '../../ui/AppMenu.tsx'
import { useMe } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Icon, type IconName } from '../../pixel/icons.tsx'
import { InfoTip } from '../../ui/InfoTip.tsx'
import './welcome.css'

/**
 * "/": there is no Home screen. A signed-in dancer goes straight to Train,
 * whatever they said they're here for; a visitor with no dancer gets the front door.
 */
export function Home() {
  const me = useMe()
  if (me.isPending) return <Screen name="home" title="Train WCS"><Status loading /></Screen>
  if (!me.data) return <Welcome />
  return <Navigate to="/train" replace />
}

// What it does, in order, each with a short clip of the app in use (scripts/landing/clips.mjs).
const FEATURES: { id: string; icon: IconName; title: string; line: string; shot: string; alt: string }[] = [
  {
    id: 'train', icon: 'play', title: 'Practice',
    line: 'Practice efficiently with the right drills at the right time, right in the app.',
    shot: '/landing/practice.webp', alt: 'Smart practice: the best drills for you are ticked; start, record yourself, Complete, say how it felt, Done',
  },
  {
    id: 'progress', icon: 'ranks', title: 'Track',
    line: 'Track your progress, share with friends, climb the leaderboards.',
    shot: '/landing/progress.webp', alt: 'History: what you practiced these four weeks by tag and how it felt, then a drill’s own history: each time, how it felt and your notes',
  },
  {
    id: 'share', icon: 'people', title: 'Share',
    line: 'Share a drill or a collection with a link, or a QR code to scan.',
    shot: '/landing/share.webp', alt: 'Sharing a collection: its picture with its drills and a QR code to open it, then the share sheet',
  },
  {
    id: 'discover', icon: 'search', title: 'Discover',
    line: 'Discover top drills from the community and save them to your library.',
    shot: '/landing/discover.webp', alt: 'Discover: the top drills other dancers shared; open one and save it to your library',
  },
]

/**
 * The front door for visitors with no dancer: the name, then what it does,
 * each a heading, a clip of the app and one line, then the way in.
 */
function Welcome() {
  return (
    <main className="screen welcome" data-testid="screen-welcome">
      <div className="screen-head">
        <span className="row" style={{ gap: 8, alignItems: 'center' }}>
          <BrandMark size={28} />
          <h1 style={{ margin: 0, fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 22 }}>TRAIN WCS</h1>
        </span>
        <span className="row" style={{ gap: 8 }}>
          <Link to="/login" className="btn" style={{ fontSize: 14 }}>Log in</Link>
          <Link to="/start" className="btn btn-primary" style={{ fontSize: 14 }} data-testid="welcome-signup">Sign up</Link>
        </span>
      </div>
      <p className="muted welcome-lede" data-testid="welcome-lede">A cutting edge West Coast Swing learning platform.</p>
      <div className="welcome-features" data-testid="welcome-points">
        {FEATURES.map((f) => (
          <section key={f.id} id={f.id} className="welcome-feature" aria-labelledby={`${f.id}-title`}>
            <h2 id={`${f.id}-title`} className="row welcome-feature-title">
              <span aria-hidden="true" style={{ color: 'var(--gold)', display: 'flex' }}><Icon name={f.icon} size={24} /></span>
              {f.title}
            </h2>
            <figure className="welcome-phone">
              <FeatureClip still={f.shot} alt={f.alt} />
            </figure>
            <p className="muted welcome-feature-text">{f.line}</p>
          </section>
        ))}
      </div>
      <section className="welcome-end stack" aria-labelledby="welcome-end-title">
        <h2 id="welcome-end-title" style={{ margin: 0 }}>Ready to practice?</h2>
        <Link to="/start" className="btn btn-primary btn-block" style={{ minHeight: 58 }} data-testid="welcome-start-end">Start practicing: it’s free</Link>
        <p className="muted" style={{ margin: 0, textAlign: 'center', fontSize: 14 }} data-testid="welcome-free"><a href="https://github.com/dgarwin/learnwcs" target="_blank" rel="noopener noreferrer" data-testid="welcome-source">Open Source</a>. No account needed <InfoTip label="No account needed">Without an account, your data is deleted after 7 days of not opening the app.</InfoTip></p>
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
