import { useEffect, useRef } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAddFriend, useMe, useProfile } from '../../data/hooks.ts'
import { Studio } from '../../pixel/Studio.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { possessive } from '../content/format.ts'
import { writeDraft } from './draft.ts'
import { previewItems } from './helpers.ts'
import { journey } from './journey.ts'
import '../studio/studio.css'
import './onboarding.css'

const TYPE_LABEL: Record<string, [string, string]> = {
  video: ['video', 'videos'], song: ['song', 'songs'], playlist: ['playlist', 'playlists'], note: ['note', 'notes'], drill: ['drill', 'drills'],
}

/** S1. Landing from someone's link (J1): their sprite, catchphrase and a peek at their studio. No sign-up wall. */
export function Landing() {
  const { handle = '' } = useParams()
  const [params] = useSearchParams()
  const via = params.get('via') === 'qr' ? 'qr' : 'link'
  const profile = useProfile(handle.toLowerCase())
  const me = useMe()
  const add = useAddFriend()
  const navigate = useNavigate()
  const p = profile.data
  const opened = useRef('')

  useEffect(() => {
    if (!p || opened.current === p.handle) return
    opened.current = p.handle
    journey('link_opened', { from: p.handle, via, signedIn: !!me.data })
  }, [p, via, me.data])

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

  const startHref = `/start?from=${encodeURIComponent(p.handle)}&via=${via}`
  const remember = () => writeDraft({ from: p.handle, via })
  const mine = !!me.data && me.data.handle === p.handle
  const signedIn = !!me.data && !mine
  const counts = Object.entries(p.counts).filter(([, n]) => n > 0)

  return (
    <main className="screen onb onb-landing" data-testid="screen-landing">
      <div className="screen-head">
        <span className="onb-brand">8 BIT WCS</span>
        {/* Log in, not the last onboarding step: a new dancer who tapped this
            used to skip making their dancer and got an empty default one. */}
        {!me.data && <Link to="/login" className="onb-link" onClick={remember} data-testid="landing-login">Log in</Link>}
      </div>
      <div className="studio-frame" style={{ position: 'relative' }} data-testid="landing-studio">
        <Studio
          room={p.studio.room}
          look={p.sprite}
          move={p.move}
          items={previewItems(p)}
          aria-label={`${possessive(p.displayName)} studio`}
          onItemTap={() => {
            remember()
            void navigate(signedIn || mine ? `/s/${p.uid}` : startHref)
          }}
        />
        {p.catchphrase && <p className="studio-bubble" data-testid="catchphrase">{p.catchphrase}</p>}
      </div>
      <div className="stack">
        <h1>{mine ? 'This is your landing page' : `${p.displayName} wants to be your dance friend`}</h1>
        <p className="muted" style={{ fontSize: 17, lineHeight: 1.45, margin: 0 }}>
          {mine
            ? 'Anyone who opens your link sees this, and can make a dancer to join you.'
            : signedIn
              ? `Add ${p.displayName} to your world and visit their studio any time.`
              : `8 Bit WCS is a tiny pixel world for the West Coast Swing scene. Make a dancer and ${p.displayName} becomes your first friend in it.`}
        </p>
      </div>
      {counts.length > 0 && (
        <ul className="onb-chips" aria-label={`In ${possessive(p.displayName)} studio`}>
          <li>In {possessive(p.displayName)} studio:</li>
          {counts.map(([type, n]) => <li key={type}>{n} {TYPE_LABEL[type][n === 1 ? 0 : 1]}</li>)}
        </ul>
      )}
      <div className="onb-spacer" />
      <div className="stack" style={{ gap: 12 }}>
        {mine ? (
          <Link to="/map" className="btn btn-primary btn-block" style={{ minHeight: 58 }}>Go to my world</Link>
        ) : signedIn ? (
          <>
            <button
              type="button"
              className="btn btn-primary btn-block"
              style={{ minHeight: 58 }}
              disabled={add.isPending}
              onClick={() => add.mutate({ handle: p.handle, via }, {
                onSuccess: (r) => {
                  journey('friend_made', { from: p.handle, via, created: r.created })
                  void navigate(`/s/${r.friend.uid}`)
                },
              })}
            >
              Add {p.displayName} to your world
            </button>
            {add.isError && <p className="onb-alert" role="alert">We couldn’t add {p.displayName} just now. Please try again.</p>}
          </>
        ) : (
          <>
            <Link to={startHref} className="btn btn-primary btn-block" style={{ minHeight: 58, fontSize: 21 }} onClick={remember}>
              Make my dancer
            </Link>
            <p className="muted" style={{ textAlign: 'center', fontSize: 14, margin: 0 }}>Takes about 2 minutes. Nothing to install.</p>
          </>
        )}
      </div>
    </main>
  )
}
