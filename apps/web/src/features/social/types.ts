// The social read the DataClient interface doesn't have yet (proposed to the
// coordinator as DataClient.eventNight). Kept free of DOM types: the api's
// emulator tests typecheck firestore.ts, which imports these.
import type { CheckinStatus } from '@8bit/shared'

export interface NightCheckin {
  uid: string
  status: CheckinStatus
}

/** An event's night: the local day check-ins are filed under, mine, and my friends'. */
export interface EventNight {
  eventId: string
  day: string
  mine: CheckinStatus | null
  friends: NightCheckin[]
}

export interface SocialExtras {
  eventNight(eventId: string): Promise<EventNight>
}
