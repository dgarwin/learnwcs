// Event-night types now live on the DataClient contract (data/client.ts).
export type { EventNight, NightCheckin } from '../../data/client.ts'

import type { EventNight } from '../../data/client.ts'
export interface SocialExtras {
  eventNight(eventId: string): Promise<EventNight>
}
