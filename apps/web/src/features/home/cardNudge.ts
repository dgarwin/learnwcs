// "Your dance card is ready" on Home (WS-TIDY): a one-time, gentle card for a
// new player who hasn't seen their dance card yet. The first-visit tour can
// end on the inviter's video, and Back from there goes to the inviter's
// studio, not the card; this brings them to it later.
//
// It is pending from the moment the dancer is saved, and done for good once
// the card is opened (/start/card or /share/card), shared, or dismissed.
// Kept on the device only.
const KEY = '8bit.cardNudge'

type State = 'pending' | 'done'

function read(): State | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'pending' || v === 'done' ? v : null
  } catch {
    return null
  }
}

function write(v: State) {
  try {
    localStorage.setItem(KEY, v)
  } catch {
    // Private mode: the card just won't show.
  }
}

/** Right after the dancer is saved. Never brings the card back once it's done. */
export function cardNudgePending() {
  if (read() !== 'done') write('pending')
}

/** The card was opened, shared, or the nudge dismissed. */
export function cardNudgeDone() {
  write('done')
}

export function showCardNudge(): boolean {
  return read() === 'pending'
}
