// The copy test: every template and every generated reminder names something
// concrete (a person, an item or an event) and never guilt-trips.
import { describe, expect, it } from 'vitest'
import type { ItemType } from '@8bit/shared'
import { BANNED, TEMPLATES, composeMessage, concreteName, type News } from '../src/reminders/messages.ts'
import { START, dailyNews, settings, sim, BOP } from './world.ts'

const AT = '2027-01-05T12:00:00.000Z'
const TYPES: ItemType[] = ['video', 'song', 'playlist', 'note', 'drill']
const SAMPLES: News[] = [
  { kind: 'poke', at: AT, from: { uid: 'u_maya', name: 'Maya' } },
  { kind: 'poke', at: AT, from: { uid: 'u_rio', name: 'Coach Rio' }, eventName: 'Bop Night' },
  ...TYPES.map((t): News => ({ kind: 'item', at: AT, from: { uid: 'u_wren', name: 'Coach Wren' }, itemId: 'it_1', itemType: t, title: 'Anchor step, slow' })),
  { kind: 'circuit', at: AT, from: { uid: 'u_jun', name: 'Jun' }, circuitId: 'c1', title: 'Ten-minute warm-up' },
  { kind: 'event', at: AT, eventId: 'ev_bop', eventName: 'Bop Night', startTime: '20:00' },
  { kind: 'event', at: AT, eventId: 'ev_sun', eventName: 'Sunday Social', startTime: '18:30' },
]

function check(news: News, body: string) {
  expect(body, body).toContain(concreteName(news))
  if (news.kind === 'item' || news.kind === 'circuit') expect(body).toContain(news.title)
  if (news.kind === 'poke' && news.eventName) expect(body).toContain(news.eventName)
  expect(body, body).not.toMatch(BANNED)
  expect(body, body).not.toMatch(/missed|streak|haven't|haven’t|you have not|come back|days? in a row|lost/i)
}

describe('reminder copy', () => {
  it('covers every template', () => {
    expect(new Set(SAMPLES.map((s) => s.kind))).toEqual(new Set(Object.keys(TEMPLATES)))
  })
  for (const n of SAMPLES) {
    it(`${n.kind}: names something concrete, no guilt`, () => {
      const m = composeMessage(n)
      check(n, m.body)
      expect(m.title).not.toMatch(BANNED)
      expect(m.url).toMatch(/^\/(s|e)\//)
    })
  }
  it('a typed title with a banned word is never sent as is', () => {
    const n: News = { kind: 'item', at: AT, from: { uid: 'u_maya', name: 'Maya' }, itemId: 'x', itemType: 'note', title: 'The streak I lost' }
    const m = composeMessage(n)
    expect(m.body).not.toMatch(BANNED)
    expect(m.body).toContain('Maya')
  })
  it('every message the job generated over 60 days passes too', async () => {
    const s = sim(START, settings())
    s.w.events.ev_bop = BOP
    s.w.places.u_me = ['ev_bop']
    await s.open(START)
    let i = 0
    await s.runUntil(new Date(START.getTime() + 60 * 86_400_000), (now) => {
      const news = dailyNews(s.w)
      news(now)
      if (now.getUTCHours() === 15 && now.getUTCMinutes() === 0 && i++ % 3 === 0) {
        s.w.pokes.push({ from: 'u_jun', to: 'u_me', createdAt: now.toISOString() })
      }
    })
    expect(s.sends.length).toBe(5)
    for (const x of s.sends) {
      expect(x.msg.body).toMatch(/Maya|Jun|Bop Night/)
      expect(x.msg.body).not.toMatch(BANNED)
    }
  })
})
