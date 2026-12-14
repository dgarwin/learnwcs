import { Link, useParams } from 'react-router'
import { useEvent, useWorld } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { EventStudio } from '../studio/EventStudio.tsx'

const DAY: Record<string, string> = { MO: 'Mondays', TU: 'Tuesdays', WE: 'Wednesdays', TH: 'Thursdays', FR: 'Fridays', SA: 'Saturdays', SU: 'Sundays' }

/** /e/:eventId (S14). An event's space. WS-SOCIAL adds check-ins. */
export function EventScreen() {
  const { eventId = '' } = useParams()
  const event = useEvent(eventId)
  const world = useWorld()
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
      <p className="muted">{[day, `${e.startTime}–${e.endTime}`, e.venue].filter(Boolean).join(' · ')}</p>
      {/* WS-STUDIO: the event's room and what it shares. */}
      <EventStudio eventId={eventId} event={e} />
      <button type="button" className="btn btn-primary btn-block" disabled>I’m here: check in</button>
      <Link to="/map" className="btn btn-block">See it on the map</Link>
    </Screen>
  )
}
