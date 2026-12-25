import { useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useCircuits, useItems, useMe, useProfile } from '../../data/hooks.ts'
import type { StudioSlot } from '../../pixel/studio.ts'
import { Status } from '../../ui/Screen.tsx'
import { itemHref, possessive } from '../content/format.ts'
import { StudioRoom } from '../studio/StudioRoom.tsx'
import { slotHref } from '../studio/slots.ts'
import { useDraft } from './draft.ts'
import { tourTarget } from './helpers.ts'
import { journey, journeyOnce } from './journey.ts'
import { STARTER_HANDLE } from './steps.ts'

// One thing to do on the first visit: open what they left out for you.
const TOUR: Record<StudioSlot, { open: string; tell: (name: string) => string }> = {
  drill: { open: 'Try the drill', tell: (n) => `${n} left a one-minute drill on the mat for you.` },
  circuit: { open: 'Look at the circuit', tell: (n) => `${n} put a circuit on the board for you.` },
}

/** S6. A short tour of the studio of whoever brought you in, ending on their drill (or circuit). */
export function FirstVisit() {
  const [params] = useSearchParams()
  const [d] = useDraft()
  const navigate = useNavigate()
  const handle = params.get('from') ?? d.from ?? STARTER_HANDLE
  const profile = useProfile(handle)
  const p = profile.data
  const items = useItems({ kind: 'user', id: p?.uid ?? '' })
  const circuits = useCircuits({ kind: 'user', id: p?.uid ?? '' })
  const target = tourTarget(items.data ?? [], circuits.data ?? [])
  const isFriend = handle === d.from
  // Where the app opens for you: Train if you came to dance, else the map.
  const me = useMe()
  const home = me.data?.focus === 'train' ? '/train' : '/map'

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
          <StudioRoom label={`${possessive(name)} studio`} room={p.studio.room} look={p.sprite} move={p.move} catchphrase={p.catchphrase} items={items.data ?? []} circuits={circuits.data ?? []} />
        </div>
      )}
      <section className="onb-tour" aria-labelledby="tour-title">
        <h1 id="tour-title">{step ? step.tell(name) : `${name} hasn’t put anything out yet.`}</h1>
      </section>
      <div className="onb-spacer" />
      <div className="onb-visit-actions">
        {target && step ? (
          <>
            <Link to={home} className="btn" onClick={() => journey('tour_skipped', { owner: handle })}>Skip tour</Link>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                journeyOnce('first_content', { owner: handle, slot: target.slot })
                // After it, "Done" carries on to your world.
                void navigate(target.slot === 'drill' ? `${itemHref(target.id)}?next=${home}` : slotHref('circuit', target.id))
              }}
            >
              {step.open}
            </button>
          </>
        ) : (
          <Link to={home} className="btn btn-primary btn-block">Go to my world</Link>
        )}
      </div>
    </main>
  )
}
