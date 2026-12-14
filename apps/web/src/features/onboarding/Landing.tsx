import { Link, useParams } from 'react-router'
import { useProfile } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'

const TYPE_LABEL: Record<string, [string, string]> = {
  video: ['video', 'videos'], song: ['song', 'songs'], playlist: ['playlist', 'playlists'], note: ['note', 'notes'], drill: ['drill', 'drills'],
}

/** S1. Landing from someone's link (J1): their sprite, catchphrase and a peek at their studio. No sign-up wall. */
export function Landing() {
  const { handle = '' } = useParams()
  const profile = useProfile(handle)
  const p = profile.data

  if (profile.isPending) return <Screen name="landing" title="8 Bit WCS"><Status loading /></Screen>
  if (!p) {
    return (
      <Screen name="landing" title="We couldn’t find that dancer">
        <Status error={profile.error} />
        <p className="muted">The link may be old. You can still make your own dancer.</p>
        <Link to="/start" className="btn btn-primary btn-block">Make my dancer</Link>
      </Screen>
    )
  }

  const counts = Object.entries(p.counts).filter(([, n]) => n > 0)
  return (
    <main className="screen" data-testid="screen-landing" style={{ gap: 20 }}>
      <div className="screen-head">
        <span style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 20, color: 'var(--gold)', letterSpacing: 1 }}>8 BIT WCS</span>
        <Link to="/start/save" className="btn" style={{ border: 0, background: 'none', color: 'var(--muted)' }}>Sign in</Link>
      </div>
      <div className="stage pixelated">
        <div className="stage-sprite"><Sprite look={p.sprite} pose="dance" size={3} /></div>
        <div className="bubble" data-testid="catchphrase">{p.catchphrase}</div>
      </div>
      <div className="stack">
        <h1 style={{ fontSize: 34 }}>{p.displayName} wants to be your dance friend</h1>
        <p className="muted" style={{ fontSize: 17 }}>
          8 Bit WCS is a tiny pixel world for the West Coast Swing scene. Make a dancer and {p.displayName} becomes your first friend in it.
        </p>
      </div>
      {counts.length > 0 && (
        <ul className="row wrap" style={{ gap: 8 }} aria-label={`In ${p.displayName}’s studio`}>
          <li className="card card-outline" style={{ padding: '6px 10px', fontSize: 14, fontWeight: 600 }}>In {p.displayName}’s studio:</li>
          {counts.map(([type, n]) => (
            <li key={type} className="card card-outline" style={{ padding: '6px 10px', fontSize: 14 }}>
              {n} {TYPE_LABEL[type][n === 1 ? 0 : 1]}
            </li>
          ))}
        </ul>
      )}
      <div className="stack" style={{ marginTop: 'auto' }}>
        <Link to={`/start?from=${encodeURIComponent(p.handle)}`} className="btn btn-primary btn-block" style={{ minHeight: 58 }}>
          Make my dancer
        </Link>
        <p className="muted" style={{ textAlign: 'center', fontSize: 14 }}>Takes about 2 minutes. Nothing to install.</p>
      </div>
    </main>
  )
}
