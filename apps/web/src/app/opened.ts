// The "app opened" signal for gentle reminders (WS-REMIND). On open, and when
// the app comes back to the foreground, at most once an hour, the signed-in
// person writes users/{uid}/private/presence {openedAt: server time}. A jobs
// trigger turns that into a fresh reminder schedule (reminderState stays
// jobs-only). The rules also hold it to once every 50 minutes.
//
// Only the Firestore build sends it, and Firebase is loaded lazily, so the
// fake build and the first load pay nothing.
import { firebaseWorthLoading } from '../data/storedSession.ts'
import { dataKind } from '../data/select.ts'

export const OPENED_EVERY_MS = 3600_000
const KEY = (uid: string) => `8bit.openedAt.${uid}`

export interface OpenedDeps {
  /** Resolves each signed-in uid as it appears (and on later sign-ins). */
  onUser: (cb: (uid: string | null) => void) => void
  write: (uid: string) => Promise<void>
  now: () => number
  storage: Pick<Storage, 'getItem' | 'setItem'> | null
  /** Calls back when the page comes to the foreground. */
  onVisible: (cb: () => void) => void
}

/** Wires the signal up. Returns the "maybe send now" function, for tests. */
export function startOpened(deps: OpenedDeps): () => Promise<boolean> {
  let uid: string | null = null
  let inFlight = false
  const maybeSend = async (): Promise<boolean> => {
    if (!uid || inFlight) return false
    const last = Number(deps.storage?.getItem(KEY(uid)) ?? 0)
    if (deps.now() - last < OPENED_EVERY_MS) return false
    inFlight = true
    const who = uid
    try {
      await deps.write(who)
      deps.storage?.setItem(KEY(who), String(deps.now()))
      return true
    } catch {
      // Best effort: a missed signal only means the schedule resets on the next open.
      return false
    } finally {
      inFlight = false
    }
  }
  deps.onUser((u) => {
    uid = u
    void maybeSend()
  })
  deps.onVisible(() => void maybeSend())
  return maybeSend
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** Starts the signal for this build (Firestore builds only). */
export function startOpenedSignal(): void {
  if (dataKind() !== 'firestore') return
  void firebaseWorthLoading().then(() => Promise.all([import('../data/firebase.ts'), import('firebase/auth'), import('firebase/firestore')])).then(
    ([{ getFirebase }, { onAuthStateChanged }, { doc, serverTimestamp, setDoc }]) => {
      const { auth, db } = getFirebase()
      startOpened({
        onUser: (cb) => onAuthStateChanged(auth, (u) => cb(u?.uid ?? null)),
        write: (uid) => setDoc(doc(db, 'users', uid, 'private', 'presence'), { openedAt: serverTimestamp() }),
        now: () => Date.now(),
        storage: safeStorage(),
        onVisible: (cb) =>
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') cb()
          }),
      })
    },
    () => {},
  )
}
