// Document ids that more than one service builds.

/** friendships/{a_b}, with the two uids sorted so either side finds it. */
export function friendshipId(u1: string, u2: string): string {
  if (u1 === u2) throw new Error('cannot befriend yourself')
  return u1 < u2 ? `${u1}_${u2}` : `${u2}_${u1}`
}

/** checkins/{eventId_yyyy-mm-dd} */
export function checkinId(eventId: string, day: string): string {
  return `${eventId}_${day}`
}

/** A link to someone's landing page; this is what dance-card QR codes hold. */
export function profileUrl(origin: string, handle: string): string {
  return `${origin.replace(/\/$/, '')}/u/${handle}`
}

/** An event poster QR code holds this; scanning it adds the place. */
export function eventCodeUrl(origin: string, code: string): string {
  return `${origin.replace(/\/$/, '')}/e/code/${code}`
}
