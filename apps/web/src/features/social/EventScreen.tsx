import { Link, useNavigate, useParams } from 'react-router'
import type { EventDoc, ItemDoc, SpriteLook, WithId } from '@8bit/shared'
import { useAddPlace, useCircuits, useEvent, useFriends, useItems, useWorld } from '../../data/hooks.ts'
import { StudioContents } from '../studio/StudioRoom.tsx'
import { studioFill } from '../studio/slots.ts'
import { itemHref } from '../content/format.ts'
import { Sprite } from '../../pixel/Sprite.tsx'
import { Studio } from '../../pixel/Studio.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { errorText, useEventNight } from './data.ts'
import { tonight, weekday } from './eventTime.ts'
import { clock, nextDay, useNow, when } from './format.ts'
import { CheckinButtons, PersonRow, PokeButton } from './parts.tsx'
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH

const GUEST_SPOTS = ['8%', '30%', '62%']

/** The event's room with its mascot, and friends who are here tonight dancing in it. */
export function EventStage({ event, guests = [], items = [] }: { event: WithId<EventDoc>; guests?: SpriteLook[]; items?: readonly WithId<ItemDoc>[] }) {
  const navigate = useNavigate()
  const fill = studioFill(items)
  return (
    <div className="event-stage">
      <Studio
        room="loft"
        owner={event.sprite ? { look: event.sprite, pose: 'dance' } : undefined}
        items={fill.items}
        onItemTap={(slot) => {
          const id = fill.ids[slot]
          if (id) void navigate(itemHref(id))
        }}
        aria-label={`${event.name}’s studio`}
      />
      {guests.slice(0, GUEST_SPOTS.length).map((g, i) => (
        <span key={i} className="guest" style={{ left: GUEST_SPOTS[i] }}>
          <Sprite look={g} height={56} pose={i % 2 ? 'dance' : 'stand'} flip={i % 2 === 1} />
        </span>
      ))}
    </div>
  )
}

/** /e/:eventId. An event's space: when, where, who's here tonight, and check-in. */
export function EventScreen() {
  const { eventId = '' } = useParams()
  const event = useEvent(eventId)
  const e = event.data

  if (event.isPending) return <Screen name="event" title="Event" back="/map"><Status loading /></Screen>
  if (!e) {
    return (
      <Screen name="event" title="No event here" back="/map">
        <Status error={event.error} />
        <p className="muted">Scan the event’s code to add it to your world.</p>
      </Screen>
    )
  }
  return <EventBody e={e} />
}

function EventBody({ e }: { e: WithId<EventDoc> }) {
  const now = useNow()
  const world = useWorld()
  const items = useItems({ kind: 'event', id: e.id })
  const circuits = useCircuits({ kind: 'event', id: e.id })
  const night = useEventNight(e.id)
  const friends = useFriends()
  const add = useAddPlace()
  const inWorld = world.data?.nodes.some((n) => n.id === e.id)
  const occ = tonight(e, now)
  const byId = new Map((friends.data ?? []).map((f) => [f.id, f]))
  const blocked = useBlocked() // WS-LAUNCH: blocked people are not shown as here
  const here = (night.data?.friends ?? []).filter((f) => byId.has(f.uid) && !blocked.isBlocked(f.uid))
  const guests = here.filter((f) => f.status === 'here').map((f) => byId.get(f.uid)!.sprite)
  const next = nextDay(e.schedule, weekday(now.toLocaleDateString('en-CA', { timeZone: e.tz })))
  const notes = (items.data ?? []).filter((i) => i.type === 'note' && i.text)

  return (
    <Screen name="event" title={e.name} back="/map">
      <div className="stack" style={{ gap: 4 }}>
        <span className="kicker kicker-coral">{occ ? (occ.start.getTime() <= now.getTime() ? 'On now' : `Tonight at ${clock(e.startTime)}`) : next ? `Next: ${next}` : 'Event'}</span>
        <p className="muted" data-testid="event-when">{when(e)} · {e.venue}</p>
      </div>
      <EventStage event={e} guests={guests} items={items.data} />

      {notes.map((n) => (
        <div key={n.id} className="note-card"><b>From the organizers</b><span>{n.text}</span></div>
      ))}
      {/* WS-STUDIO: what the organizers shared, each opening the content view. */}
      {items.data && (
        <StudioContents items={items.data} circuits={circuits.data ?? []} mine={false} empty="The organizers haven’t shared anything else yet." />
      )}

      <section className="stack" style={{ gap: 8 }} aria-labelledby="here-tonight">
        <h2 id="here-tonight" className="kicker">Who’s here tonight</h2>
        {here.length === 0 ? (
          <p className="muted" data-testid="here-empty">{occ ? 'None of your friends have checked in yet tonight.' : `Check-ins open on the night${next ? `: ${next} at ${clock(e.startTime)}` : ''}.`}</p>
        ) : (
          <ul className="people" data-testid="here-list">
            {here.map((f) => {
              const u = byId.get(f.uid)!
              return (
                <PersonRow
                  key={f.uid}
                  testid={`here-${u.handle}`}
                  look={u.sprite}
                  name={u.displayName}
                  line={f.status === 'here' ? 'Here now' : 'Dancing from home'}
                  action={<PokeButton to={f.uid} name={u.displayName} eventId={e.id} label={f.status === 'home' ? 'Poke: come!' : 'Poke'} />}
                />
              )
            })}
          </ul>
        )}
      </section>

      <CheckinButtons eventId={e.id} eventName={e.name} mine={night.data?.mine ?? null} big />
      {world.data && !inWorld && (
        <>
          <button type="button" className="btn btn-block" disabled={add.isPending || add.isSuccess} onClick={() => add.mutate(e.code)}>
            {add.isSuccess ? `${e.name} is in your world` : 'Add to my world'}
          </button>
          {add.isError && <p role="alert" className="notice" data-tone="warn">{errorText(add.error)}</p>}
        </>
      )}
      <Link to="/map" className="btn btn-block">See it on the map</Link>
    </Screen>
  )
}
