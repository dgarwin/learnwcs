import { useState } from 'react'
import { FINALE, STAGES, WEEKS } from '../content/curriculum'
import type { Role } from '../content/types'
import { stageKey, useProgress, useStore } from '../state/store'

/** How many of a week's seven stages are done. */
export function useWeekProgress() {
  const { stages } = useProgress()
  const done = (n: number) => STAGES.filter((s) => stages[stageKey(n, s.id)] !== undefined).length
  const finished = (n: number) => stages[stageKey(n, FINALE.id)] !== undefined
  return { done, finished }
}

/**
 * The ☰ menu: every week's game, your role, and starting over.
 * `onBackToGame` adds a way back when you are in a practice drill.
 */
export function Menu({ week, onWeek, onBackToGame }: { week: number; onWeek: (n: number) => void; onBackToGame?: () => void }) {
  const [open, setOpen] = useState(false)
  const store = useStore()
  const { role } = useProgress()
  const { done, finished } = useWeekProgress()
  const [sure, setSure] = useState(false)
  const go = (f: () => void) => () => {
    setOpen(false)
    f()
  }
  return (
    <>
      <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Menu" aria-expanded={open} title="Menu">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      {open && (
        <div className="menu-scrim" onClick={() => setOpen(false)}>
          <nav className="menu" onClick={(e) => e.stopPropagation()} aria-label="Menu">
            <div className="menu-head">
              <span className="wordmark">Boogie Buddy</span>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close menu">
                ✕
              </button>
            </div>
            {onBackToGame && (
              <button className="btn primary" onClick={go(onBackToGame)}>
                Back to the game 🕹️
              </button>
            )}
            <p className="eyebrow">Weeks</p>
            <ul className="menu-weeks">
              {WEEKS.map((w) => (
                <li key={w.n}>
                  <button className={`menu-week ${w.n === week ? 'now' : ''}`} onClick={go(() => onWeek(w.n))} aria-current={w.n === week}>
                    <b>
                      Week {w.n}: {w.title}
                    </b>
                    <small>{finished(w.n) ? 'Complete ✓' : `${done(w.n)} of ${STAGES.length}`}</small>
                  </button>
                </li>
              ))}
            </ul>
            <p className="eyebrow">Dancing as</p>
            <div className="seg-toggle" role="group" aria-label="Role">
              {(['leader', 'follower'] as Role[]).map((r) => (
                <button key={r} aria-pressed={role === r} className={role === r ? 'on' : ''} onClick={() => store.setRole(r)}>
                  {r === 'leader' ? 'Leader' : 'Follower'}
                </button>
              ))}
            </div>
            <div className="menu-foot">
              <p className="muted small">Your progress is saved on this phone, in this browser.</p>
              <button className={`btn ghost small ${sure ? 'danger' : ''}`} onClick={() => (sure ? store.reset() : setSure(true))} onBlur={() => setSure(false)}>
                {sure ? 'Tap again to erase everything and start over' : 'Start over'}
              </button>
              <p className="credit">
                Vibe Coded by{' '}
                <a href="https://makeuhot.dance/" target="_blank" rel="noopener">
                  David Garwin
                </a>
              </p>
            </div>
          </nav>
        </div>
      )}
    </>
  )
}
