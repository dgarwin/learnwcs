// The words of a reminder. Every message points at one concrete new thing in
// the person's world (a friend, their item or circuit, an event tonight) and
// invites, never scolds: no missed days, no streaks, no "you haven't".
import type { ItemType } from '@8bit/shared'

/** Something new in someone's world, in the order we prefer to mention it. */
export type News =
  | { kind: 'poke'; at: string; from: { uid: string; name: string }; eventName?: string }
  | { kind: 'item'; at: string; from: { uid: string; name: string }; itemId: string; itemType: ItemType; title: string }
  | { kind: 'circuit'; at: string; from: { uid: string; name: string }; circuitId: string; title: string }
  | { kind: 'event'; at: string; eventId: string; eventName: string; startTime: string }

export interface ReminderMessage {
  title: string
  body: string
  /** A same-origin path the notification opens. */
  url: string
  /** Replaces an earlier reminder still on screen instead of stacking. */
  tag: 'reminder'
  kind: News['kind']
}

const TYPE_WORD: Record<ItemType, string> = {
  video: 'video',
  song: 'song',
  playlist: 'playlist',
  note: 'note',
  drill: 'drill',
}

/** Words that must never appear in a reminder (Gate 2, "Reminders"). */
export const BANNED = /missed|streak|haven't|haven’t|you have not|come back|days? in a row|lost/i

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)
const q = (s: string) => `“${clip(s.trim(), 60)}”`

/** 20:00 → 8 pm, 18:30 → 6:30 pm. */
export function friendlyTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h >= 12 ? 'pm' : 'am'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, '0')} ${suffix}`
}

/** One template per kind of news. Each one names the person, the thing or the event. */
export const TEMPLATES: { [K in News['kind']]: (n: Extract<News, { kind: K }>) => Omit<ReminderMessage, 'title' | 'tag' | 'kind'> } = {
  poke: (n) => ({
    body: n.eventName ? `${n.from.name} poked you from ${n.eventName}. Say hi?` : `${n.from.name} poked you. Say hi?`,
    url: `/s/${n.from.uid}`,
  }),
  item: (n) => ({
    body: `${n.from.name} left a new ${TYPE_WORD[n.itemType]} in their studio: ${q(n.title)}. Got a minute?`,
    url: `/s/${n.from.uid}`,
  }),
  circuit: (n) => ({
    body: `${n.from.name} shared a new circuit, ${q(n.title)}. Want to give it a spin?`,
    url: `/s/${n.from.uid}`,
  }),
  event: (n) => ({
    body: `${n.eventName} is on tonight at ${friendlyTime(n.startTime)}. Fancy a warm-up first?`,
    url: `/e/${n.eventId}`,
  }),
}

export function composeMessage(news: News): ReminderMessage {
  const t = TEMPLATES[news.kind] as (n: News) => Omit<ReminderMessage, 'title' | 'tag' | 'kind'>
  const msg: ReminderMessage = { title: '8 Bit WCS', tag: 'reminder', kind: news.kind, ...t(news) }
  // A last guard: a title someone typed could contain a word we never send.
  if (BANNED.test(msg.body)) {
    const who = news.kind === 'event' ? news.eventName : news.from.name
    msg.body = news.kind === 'event' ? `${who} is on tonight. Fancy a warm-up first?` : `Something new from ${who} is waiting in their studio.`
    if (BANNED.test(msg.body)) msg.body = 'Something new is waiting in your world.'
  }
  return msg
}

/** The concrete thing a message must name: used by the copy test. */
export function concreteName(news: News): string {
  return news.kind === 'event' ? news.eventName : news.from.name
}

const PRIORITY: Record<News['kind'], number> = { poke: 0, item: 1, circuit: 1, event: 2 }

/** The one piece of news to mention: a poke, then a friend's newest item or circuit, then an event tonight. */
export function pickNews(all: News[]): News | null {
  if (all.length === 0) return null
  return [...all].sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind] || b.at.localeCompare(a.at))[0]
}
