import { useState } from 'react'
import type { Role, Week } from '../content/types'

/** An "i" button that opens this part's details: what it is for, its goals, its words and its patterns. */
export function PartDetails({ week, role }: { week: Week; role: Role | null }) {
  const [open, setOpen] = useState(false)
  const words = week.terms.filter((t) => !t.pattern)
  const patterns = week.terms.filter((t) => t.pattern)
  const close = () => setOpen(false)
  return (
    <>
      <button className="icon-btn" onClick={() => setOpen(true)} aria-label={`About part ${week.n}`} title={`About part ${week.n}`}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6" />
          <path d="M12 7.5v.01" />
        </svg>
      </button>
      {open && (
        <div className="menu-scrim" onClick={close}>
          <section className="feedback details" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Part ${week.n} details`}>
            <div className="menu-head">
              <div>
                <p className="eyebrow">
                  Part {week.n} · {week.focus}
                </p>
                <h2>{week.title}</h2>
              </div>
              <button type="button" className="icon-btn" onClick={close} aria-label="Close">
                ✕
              </button>
            </div>
            <p className="muted">{week.tagline}</p>
            <div>
              <h3>What you will be able to do</h3>
              <ul>
                <li>{week.movementObjective}</li>
                <li>{week.wcsObjective}</li>
                <li>{week.socialObjective}</li>
              </ul>
            </div>
            <div>
              <h3>Your goal when you dance</h3>
              {role !== 'follower' && (
                <p>
                  <b>Leaders:</b> {week.leaderGame}
                </p>
              )}
              {role !== 'leader' && (
                <p>
                  <b>Followers:</b> {week.followerGame}
                </p>
              )}
            </div>
            {words.length > 0 && (
              <div>
                <h3>Words</h3>
                <dl className="terms">
                  {words.map((t) => (
                    <div key={t.term}>
                      <dt>{t.term}</dt>
                      <dd>{t.def}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            {patterns.length > 0 && (
              <div>
                <h3>Patterns</h3>
                <dl className="terms">
                  {patterns.map((t) => (
                    <div key={t.term}>
                      <dt>{t.term}</dt>
                      <dd>{t.def}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            <button type="button" className="btn primary" onClick={close}>
              Back to the game
            </button>
          </section>
        </div>
      )}
    </>
  )
}
