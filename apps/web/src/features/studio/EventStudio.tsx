import type { EventDoc } from '@8bit/shared'
import { useCircuits, useItems } from '../../data/hooks.ts'
import { Status } from '../../ui/Screen.tsx'
import { possessive } from '../content/format.ts'
import { EVENT_ROOM } from './look.ts'
import { StudioContents, StudioRoom } from './StudioRoom.tsx'

/**
 * The studio part of an event page (/e/:eventId): the event's room with its
 * mascot and what the organizers shared. WS-SOCIAL owns the rest of the page.
 */
export function EventStudio({ eventId, event }: { eventId: string; event: EventDoc }) {
  const items = useItems({ kind: 'event', id: eventId })
  const circuits = useCircuits({ kind: 'event', id: eventId })
  return (
    <>
      <StudioRoom label={`${possessive(event.name)} studio`} room={EVENT_ROOM} look={event.sprite} items={items.data ?? []} circuits={circuits.data ?? []} />
      <Status loading={items.isPending} error={items.error} />
      {items.data && (
        <StudioContents items={items.data} circuits={circuits.data ?? []} mine={false} empty="The organizers haven’t shared anything yet." />
      )}
    </>
  )
}
