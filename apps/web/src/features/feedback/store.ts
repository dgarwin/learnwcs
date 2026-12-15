// WS-ANALYTICS: where the feedback prompt keeps its state: how many
// training sessions this person has finished, and whether they answered or
// dismissed the prompt (then it never shows again).
//
// Firestore builds keep it in users/{uid}/private/feedback (owner only; the
// rules hold `closed` once set). The fake build keeps it in localStorage.
import { dataKind } from '../../data/select.ts'

export const PROMPT_AFTER = 3

export interface FeedbackState {
  /** Finished training sessions counted so far. */
  sessions: number
  /** startedAt of the last session counted, so a re-render never counts it twice. */
  last?: string
  /** Set once, forever. */
  closed?: 'answered' | 'dismissed'
  closedAt?: string
}

export interface FeedbackStore {
  load(): Promise<FeedbackState>
  save(s: FeedbackState): Promise<void>
}

/** Counts a finished session (once per startedAt). Returns the new state. */
export async function countSession(store: FeedbackStore, startedAt: string): Promise<FeedbackState> {
  const s = await store.load()
  if (s.last === startedAt) return s
  const next = { ...s, sessions: s.sessions + 1, last: startedAt }
  await store.save(next)
  return next
}

export const shouldPrompt = (s: FeedbackState) => !s.closed && s.sessions >= PROMPT_AFTER

/** Closes the prompt for good. */
export async function closePrompt(store: FeedbackStore, how: 'answered' | 'dismissed', now = new Date()): Promise<FeedbackState> {
  const s = await store.load()
  if (s.closed) return s
  const next = { ...s, closed: how, closedAt: now.toISOString() }
  await store.save(next)
  return next
}

const KEY = '8bit.feedback.v1'

export function localFeedbackStore(storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage()): FeedbackStore {
  return {
    async load() {
      try {
        const s = JSON.parse(storage?.getItem(KEY) ?? 'null') as FeedbackState | null
        return s && typeof s.sessions === 'number' ? s : { sessions: 0 }
      } catch {
        return { sessions: 0 }
      }
    },
    async save(s) {
      try {
        storage?.setItem(KEY, JSON.stringify(s))
      } catch {
        /* storage off: the prompt may show again, which is harmless */
      }
    },
  }
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** users/{uid}/private/feedback, loaded lazily so only Firestore builds pay for it. */
export function firestoreFeedbackStore(uid: string): FeedbackStore {
  const open = async () => {
    const [{ getFirebase }, fs] = await Promise.all([import('../../data/firebase.ts'), import('firebase/firestore')])
    return { fs, ref: fs.doc(getFirebase().db, 'users', uid, 'private', 'feedback') }
  }
  return {
    async load() {
      const { fs, ref } = await open()
      const snap = await fs.getDoc(ref)
      return snap.exists() ? (snap.data() as FeedbackState) : { sessions: 0 }
    },
    async save(s) {
      const { fs, ref } = await open()
      await fs.setDoc(ref, s)
    },
  }
}

export function feedbackStore(uid: string | undefined): FeedbackStore {
  return dataKind() === 'firestore' && uid ? firestoreFeedbackStore(uid) : localFeedbackStore()
}
