// expiresAt on nearby and check-in documents is a Firestore Timestamp at rest,
// so the TTL policy can delete them (coordinator decision 1, Gate 1). The API
// speaks ISO strings; these convert at the boundary.
import { Timestamp } from 'firebase-admin/firestore'

export const toStamp = (d: Date): Timestamp => Timestamp.fromDate(d)

/** Milliseconds since the epoch from a Timestamp (or an ISO string, as older seed data has), else null. */
export function millis(v: unknown): number | null {
  if (v && typeof (v as { toMillis?: unknown }).toMillis === 'function') return (v as Timestamp).toMillis()
  if (typeof v === 'string') {
    const t = Date.parse(v)
    return Number.isNaN(t) ? null : t
  }
  return null
}

/** True while the document's expiresAt is in the future. TTL deletion is lazy, so every read checks. */
export function live(expiresAt: unknown, now: Date): boolean {
  const t = millis(expiresAt)
  return t !== null && t > now.getTime()
}
