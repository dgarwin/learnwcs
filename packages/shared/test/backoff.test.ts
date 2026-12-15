import { describe, expect, it } from 'vitest'
import { backoff } from '../src/index.ts'

const DAY = 86_400_000
const start = new Date('2026-12-01T18:00:00Z')

function simulate(days: number, opens: number[] = []) {
  let s = backoff.onAppOpen(start)
  const sent: number[] = []
  for (let h = 1; h <= days * 24; h++) {
    const now = new Date(start.getTime() + h * 3_600_000)
    const day = h / 24
    if (opens.includes(day)) s = backoff.onAppOpen(now)
    if (backoff.isDue(s, now)) {
      sent.push(Math.round((now.getTime() - Date.parse(s.lastOpenAt!)) / DAY))
      s = backoff.afterSend(s, now)
    }
  }
  return { sent, s }
}

describe('reminder backoff', () => {
  it('60 days with no opens: days 1, 3, 7, 15, 31, then never', () => {
    const { sent, s } = simulate(60)
    expect(sent).toEqual([1, 3, 7, 15, 31])
    expect(s.stopped).toBe(true)
  })
  it('an app open resets the schedule', () => {
    const { sent } = simulate(60, [10])
    // 1, 3, 7 after the first open; then the open on day 10 restarts at 1, 3, 7, 15, 31 after it.
    expect(sent).toEqual([1, 3, 7, 1, 3, 7, 15, 31])
  })
})
