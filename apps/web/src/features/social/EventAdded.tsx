import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import { useAddPlace, useItems } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { errorText } from './data.ts'
import { EventStage } from './EventScreen.tsx'
import { when } from './format.ts'

/** /e/code/:code (S14, EventAdded): a poster's QR code adds the event to your world. */
export function EventAdded() {
  const { code = '' } = useParams()
  const add = useAddPlace()
  const asked = useRef('')
  useEffect(() => {
    // Once per code, even under StrictMode's double effects. addPlace is idempotent anyway.
    if (asked.current === code) return
    asked.current = code
    add.mutate(code.toUpperCase())
  }, [code, add])

  const res = add.data
  const items = useItems({ kind: 'event', id: res?.eventId ?? '' })
  if (add.isError) {
    const signedOut = (add.error as { code?: string }).code === 'unauthenticated'
    return (
      <Screen name="event-added" title={signedOut ? 'Make your dancer first' : 'That code didn’t work'}>
        <p className="muted">{signedOut ? 'Make a dancer, then scan the poster again and the event joins your world.' : errorText(add.error)}</p>
        <Link to={signedOut ? '/start' : '/scan'} className="btn btn-primary btn-block">{signedOut ? 'Make my dancer' : 'Scan again'}</Link>
        <Link to="/map" className="btn btn-block">Go to my map</Link>
      </Screen>
    )
  }
  if (!res) return <Screen name="event-added" title="Adding the event…"><Status loading /></Screen>

  const e = { ...res.event, id: res.eventId }
  const note = items.data?.find((i) => i.type === 'note' && i.text)
  return (
    <Screen name="event-added" title={`${e.name} is in your world`}>
      <div className="stack" style={{ gap: 6 }}>
        <span className="kicker kicker-coral">{res.created ? 'New place on your map' : 'Already on your map'}</span>
        <p className="muted">{when(e)} · {e.venue}</p>
      </div>
      <EventStage event={e} />
      {note && <div className="note-card"><b>From the organizers</b><span>{note.text}</span></div>}
      <div style={{ flexGrow: 1 }} />
      <Link to={`/e/${e.id}`} className="btn btn-primary btn-block">Open {e.name}</Link>
      <Link to="/map" className="btn btn-block">See it on the map</Link>
    </Screen>
  )
}
