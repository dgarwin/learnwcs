import { useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useItems, useProfile } from '../../data/hooks.ts'
import { Icon } from '../../pixel/icons.tsx'
import type { StudioSlot } from '../../pixel/studio.ts'
import { Status } from '../../ui/Screen.tsx'
import { itemHref, possessive } from '../content/format.ts'
import { StudioRoom } from '../studio/StudioRoom.tsx'
import { useDraft } from './draft.ts'
import { tourTarget } from './helpers.ts'
import { journey, journeyOnce } from './journey.ts'
import { STARTER_HANDLE } from './steps.ts'

const TOUR: Record<StudioSlot, { thing: string; open: string; tell: (name: string) => string }> = {
  video: { thing: 'TV', open: 'Open the TV', tell: (n) => `Tap the TV to watch the video ${n} picked for you.` },
  song: { thing: 'record player', open: 'Play the record', tell: (n) => `Tap the record player to hear a song ${n} loves.` },
  note: { thing: 'notebook', open: 'Open the notebook', tell: (n) => `Tap the notebook to read ${possessive(n)} note.` },
  drill: { thing: 'mat', open: 'Try the drill', tell: (n) => `Tap the mat to try ${possessive(n)} drill. Only if you feel like it.` },
}

const LEGEND: { icon: 'video' | 'song' | 'note' | 'drill'; thing: string; holds: string }[] = [
  { icon: 'video', thing: 'TV', holds: 'videos' },
  { icon: 'song', thing: 'Record player', holds: 'songs, playlists' },
  { icon: 'note', thing: 'Notebook', holds: 'notes' },
  { icon: 'drill', thing: 'Mat', holds: 'drills' },
]

/** S6. A short tour of the studio of whoever brought you in, ending on their video. */
export function FirstVisit() {
  const [params] = useSearchParams()
  const [d] = useDraft()
  const navigate = useNavigate()
  const handle = params.get('from') ?? d.from ?? STARTER_HANDLE
  const profile = useProfile(handle)
  const p = profile.data
  const items = useItems({ kind: 'user', id: p?.uid ?? '' })
  const target = tourTarget(items.data ?? [])
  const isFriend = handle === d.from

  useEffect(() => {
    if (p) journeyOnce('first_visit', { owner: p.handle, friend: isFriend })
  }, [p, isFriend])
  // Nobody to visit (an old link, or no house coach yet): straight to your world.
  const missing = profile.isSuccess && !p
  useEffect(() => {
    if (missing) void navigate('/map', { replace: true })
  }, [missing, navigate])

  const name = p?.displayName ?? 'Your friend'
  const step = target ? TOUR[target.slot] : null

  return (
    <main className="screen onb" data-testid="screen-start-visit">
      <div className="onb-visit-head">
        <b>{p ? `${possessive(name)} studio` : 'A studio'}</b>
        {p && <span className="muted" style={{ fontSize: 14 }}>{isFriend ? 'Friend since today' : 'Visiting'} · {p.homeScene.toUpperCase()}</span>}
      </div>
      <Status loading={profile.isPending || (!!p && items.isPending)} error={profile.error} />
      {p && (
        <div
          className="onb-tour-room"
          data-tour-slot={target?.slot}
          onClickCapture={(e) => {
            const hot = (e.target as Element).closest('.pixel-hotspot')
            if (hot) journeyOnce('first_content', { owner: p.handle, slot: hot.getAttribute('data-slot') ?? '' })
          }}
        >
          <StudioRoom label={`${possessive(name)} studio`} room={p.studio.room} look={p.sprite} move={p.move} catchphrase={p.catchphrase} items={items.data ?? []} />
        </div>
      )}
      <section className="onb-tour" aria-labelledby="tour-title">
        <div className="onb-group-row">
          <span className="onb-kicker">STUDIO TOUR</span>
        </div>
        <div className="stack" style={{ gap: 6 }}>
          <h1 id="tour-title">Everything in a studio is something its owner shared</h1>
          <p>{step && target ? step.tell(name) : `${name} hasn’t put anything out yet. Here’s where things go:`}</p>
        </div>
        <ul className="onb-legend">
          {LEGEND.map((l) => (
            <li key={l.thing}>
              <Icon name={l.icon} size={24} />
              <span><b>{l.thing}</b><br />{l.holds}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className="onb-spacer" />
      <div className="onb-visit-actions">
        {target && step ? (
          <>
            <Link to="/map" className="btn" onClick={() => journey('tour_skipped', { owner: handle })}>Skip tour</Link>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                journeyOnce('first_content', { owner: handle, slot: target.slot })
                void navigate(itemHref(target.id))
              }}
            >
              {step.open}
            </button>
          </>
        ) : (
          <Link to="/map" className="btn btn-primary btn-block">Go to my world</Link>
        )}
      </div>
    </main>
  )
}
