// An in-memory ReminderStore and push sender, for unit tests and local runs.
// Same semantics as the Firestore store: ISO strings compare in time order.
import type { CircuitDoc, EventDoc, ItemDoc, PokeDoc, ReminderStateDoc, SettingsDoc, UserDoc } from '@8bit/shared'
import type { DueState, PushSender, ReminderStore, SendResult } from './job.ts'
import type { ReminderMessage } from './messages.ts'

export interface MemoryWorld {
  users: Record<string, Pick<UserDoc, 'displayName'>>
  settings: Record<string, SettingsDoc>
  reminderState: Record<string, ReminderStateDoc>
  /** Sorted-pair friendships, as [a, b]. */
  friendships: [string, string][]
  pokes: PokeDoc[]
  items: Record<string, Pick<ItemDoc, 'owner' | 'type' | 'title' | 'createdAt'>>
  circuits: Record<string, Pick<CircuitDoc, 'owner' | 'name' | 'published' | 'createdAt'>>
  events: Record<string, EventDoc>
  /** uid → event ids */
  places: Record<string, string[]>
  /** uid → blocked uids */
  blocks: Record<string, string[]>
}

export function emptyWorld(): MemoryWorld {
  return { users: {}, settings: {}, reminderState: {}, friendships: [], pokes: [], items: {}, circuits: {}, events: {}, places: {}, blocks: {} }
}

export function memoryStore(w: MemoryWorld): ReminderStore {
  const clone = <T>(x: T): T => structuredClone(x)
  return {
    async dueStates(nowIso, limit, cursor) {
      const after = cursor as DueState | null
      const states = Object.entries(w.reminderState)
        .filter(([, s]) => s.nextAt !== null && s.nextAt <= nowIso)
        .map(([uid, s]) => ({ uid, state: clone(s) }))
        .sort((a, b) => cmp(a, b))
        .filter((d) => !after || cmp(d, after) > 0)
        .slice(0, limit)
      return { states, cursor: states.length === limit ? states[states.length - 1] : null }
    },
    async settings(uid) {
      return w.settings[uid] ? clone(w.settings[uid]) : null
    },
    async getState(uid) {
      return w.reminderState[uid] ? clone(w.reminderState[uid]) : null
    },
    async setState(uid, state) {
      w.reminderState[uid] = clone(state)
    },
    async updateState(uid, expectNextAt, next) {
      const cur = w.reminderState[uid]
      if (!cur || cur.stopped || cur.nextAt !== expectNextAt) return false
      w.reminderState[uid] = clone(next)
      return true
    },
    async removeTokens(uid, tokens) {
      const s = w.settings[uid]
      if (s) s.pushTokens = s.pushTokens.filter((t) => !tokens.includes(t))
    },
    async recentPokes(since) {
      return w.pokes.filter((p) => p.createdAt > since).map((p) => ({
        to: p.to, from: p.from, ...(p.eventId ? { eventId: p.eventId } : {}), createdAt: p.createdAt,
      }))
    },
    async recentItems(since) {
      return Object.entries(w.items)
        .filter(([, it]) => it.owner.kind === 'user' && it.createdAt > since)
        .map(([id, it]) => ({ id, ownerId: it.owner.id, title: it.title, type: it.type, createdAt: it.createdAt }))
    },
    async recentCircuits(since) {
      return Object.entries(w.circuits)
        .filter(([, c]) => c.published && c.owner.kind === 'user' && c.createdAt > since)
        .map(([id, c]) => ({ id, ownerId: c.owner.id, title: c.name, createdAt: c.createdAt }))
    },
    async friendIds(uid) {
      return w.friendships.flatMap(([a, b]) => (a === uid ? [b] : b === uid ? [a] : []))
    },
    async blockedIds(uid) {
      return w.blocks[uid] ?? []
    },
    async placeIds(uid) {
      return w.places[uid] ?? []
    },
    async event(id) {
      return w.events[id] ? clone(w.events[id]) : null
    },
    async displayName(uid) {
      return w.users[uid]?.displayName ?? null
    },
  }
}

const cmp = (a: DueState, b: DueState) =>
  (a.state.nextAt ?? '').localeCompare(b.state.nextAt ?? '') || a.uid.localeCompare(b.uid)

/** A sender that records every push. Tokens starting with "dead-" are reported invalid. */
export function memorySender(): PushSender & { sent: { tokens: string[]; msg: ReminderMessage }[] } {
  const sent: { tokens: string[]; msg: ReminderMessage }[] = []
  return {
    sent,
    async send(tokens, msg): Promise<SendResult> {
      sent.push({ tokens: [...tokens], msg })
      const invalid = tokens.filter((t) => t.startsWith('dead-'))
      return { invalid, sent: tokens.length - invalid.length }
    },
  }
}
