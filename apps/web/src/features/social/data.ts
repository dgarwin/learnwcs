// Social reads the DataClient interface doesn't have yet (proposed to the
// coordinator as DataClient.eventNight): who of my friends, and me, checked in
// at an event tonight. fake.ts and firestore.ts both implement it; any other
// client answers "nobody yet".
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CheckinStatus, EventDoc, WithId } from '@8bit/shared'
import type { EventNight, SocialExtras } from './types.ts'
import { DataError, type DataClient } from '../../data/client.ts'
import { useDataClient } from '../../data/context.ts'
import { keys, useCheckin, useWorld } from '../../data/hooks.ts'
import { tonight, type Occurrence } from './eventTime.ts'

export type { EventNight, NightCheckin, SocialExtras } from './types.ts'

export function eventNight(c: DataClient, eventId: string): Promise<EventNight> {
  const fn = (c as DataClient & Partial<SocialExtras>).eventNight
  if (typeof fn !== 'function') return Promise.resolve({ eventId, day: '', mine: null, friends: [] })
  return fn.call(c, eventId)
}

/** Under the "event" root, so useCheckin's invalidation refreshes it. */
const nightKey = (eventId: string) => [...keys.event(eventId), 'night'] as const

export function useEventNight(eventId: string) {
  const c = useDataClient()
  return useQuery({ queryKey: nightKey(eventId), queryFn: () => eventNight(c, eventId), enabled: !!eventId })
}

export interface WorldEvent {
  event: WithId<EventDoc>
  /** Tonight's occurrence, if it runs tonight (or is on right now). */
  occ: Occurrence | null
}

/** The events in my world, each with tonight's occurrence. */
export function useWorldEvents(now: Date) {
  const c = useDataClient()
  const world = useWorld()
  const ids = (world.data?.nodes ?? []).filter((n) => n.kind === 'event').map((n) => n.id)
  const events = useQueries({
    queries: ids.map((id) => ({ queryKey: keys.event(id), queryFn: () => c.event(id) })),
  })
  const list: WorldEvent[] = events
    .map((q) => q.data)
    .filter((e): e is WithId<EventDoc> => !!e)
    .map((event) => ({ event, occ: tonight(event, now) }))
  return {
    isPending: world.isPending || events.some((q) => q.isPending),
    error: world.error ?? events.find((q) => q.error)?.error ?? null,
    events: list,
  }
}

/** Where the browser is, asked for only when the person taps something that needs it. */
export function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new DataError('bad_request', 'This browser can’t share a location.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (err) => reject(new DataError('bad_request', err.code === err.PERMISSION_DENIED
        ? 'Location is off for 8 Bit WCS, so we can’t tell you’re here. You can still dance from home.'
        : 'We couldn’t find your location just now. Try again in a moment.')),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    )
  })
}

/** "I'm here" (asks for the location on this tap) or "Dancing from home". */
export function useCheckinAction(eventId: string) {
  const checkin = useCheckin()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (status: CheckinStatus) => {
      if (status === 'home') return checkin.mutateAsync({ eventId, status })
      const { lat, lng } = await currentPosition()
      return checkin.mutateAsync({ eventId, status, lat, lng })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: nightKey(eventId) }),
  })
}

/** A friendly line for an error from a social action. */
export function errorText(e: unknown): string {
  if (e instanceof DataError) {
    if (e.code === 'rate_limited') return 'You already poked them today. Tomorrow’s another day.'
    if (e.code === 'unauthenticated') return 'Make your dancer first, then try again.'
    return e.message
  }
  return 'Something went wrong. Please try again.'
}
