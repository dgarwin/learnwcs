import { Link, useParams } from 'react-router'
import { useEvent, useItems, useWorld } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { SpriteBox } from '../../ui/SpriteBox.tsx'

const DAY: Record<string, string> = { MO: 'Mondays', TU: 'Tuesdays', WE: 'Wednesdays', TH: 'Thursdays', FR: 'Fridays', SA: 'Saturdays', SU: 'Sundays' }

/** /e/:eventId (S14). An event's space. WS-SOCIAL adds check-ins. */
export function EventScreen() {
  const { eventId = '' } = useParams()
  const event = useEvent(eventId)
  const world = useWorld()
  const items = useItems({ kind: 'event', id: eventId })
  const e = event.data

  if (event.isPending) return <Screen name="event" title="Event"><Status loading /></Screen>
  if (!e) {
    return (
      <Screen name="event" title="No event here" back="/map">
        <Status error={event.error} />
        <p className="muted">Scan the event’s code to add it to your world.</p>
      </Screen>
    )
  }
  const inWorld = world.data?.nodes.some((n) => n.id === eventId)
  const day = DAY[/BYDAY=(\w\w)/.exec(e.schedule)?.[1] ?? '']
  return (
    <Screen name="event" title={inWorld ? `${e.name} is in your world` : e.name} back="/map">
      <div className="stage pixelated" style={{ background: 'linear-gradient(#3a1f2b 0 62%, #2a2a33 62% 100%)' }}>
        <div className="stage-sprite"><SpriteBox look={e.sprite} size={96} /></div>
      </div>
      <p className="muted">{[day, `${e.startTime}–${e.endTime}`, e.venue].filter(Boolean).join(' · ')}</p>
      <ul className="list" data-testid="event-items">
        {items.data?.map((i) => (
          <li key={i.id} className="list-row"><span className="grow">{i.title}</span><span className="muted" style={{ fontSize: 14 }}>{i.type}</span></li>
        ))}
      </ul>
      <button type="button" className="btn btn-primary btn-block" disabled>I’m here: check in</button>
      <Link to="/map" className="btn btn-block">See it on the map</Link>
    </Screen>
  )
}
