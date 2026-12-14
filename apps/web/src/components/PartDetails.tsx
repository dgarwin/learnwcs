import { useState } from 'react'
import type { Role, Week } from '../content/types'
import { useModalState } from '../analytics/setup'

/** Text with **words** in double asterisks shown in bold. */
const bold = (s: string) => s.split(/\*\*(.+?)\*\*/).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x))

/** An "i" button that opens this part's details: what it is for, its goals, its words and its patterns. */
export function PartDetails({ week, role }: { week: Week; role: Role | null }) {
  const [open, setOpen] = useState(false)
  const words = week.terms.filter((t) => !t.pattern)
  const patterns = week.terms.filter((t) => t.pattern)
  const close = () => setOpen(false)
  useModalState('details', open)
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
              <h2>
                Part {week.n} {week.title}
              </h2>
              <button type="button" className="icon-btn" onClick={close} aria-label="Close">
                ✕
              </button>
            </div>
            <div>
              <h3>Learning Objectives</h3>
              <ul>
                {week.objectives.map((o) => (
                  <li key={o}>{bold(o)}</li>
                ))}
              </ul>
            </div>
            {week.rules && (
              <div>
                <h3>{week.rules.title}</h3>
                <ul>
                  {week.rules.items.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            {week.half !== 'solo' && (
            <div>
              <h3>When you dance</h3>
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
            )}
            {[
              ['Words', words],
              ['Patterns', patterns],
            ].map(([label, list]) =>
              (list as typeof words).length ? (
                <div key={label as string}>
                  <h3>{label as string}</h3>
                  <ul className="defs">
                    {(list as typeof words).map((t) => (
                      <li key={t.term}>
                        <b>{t.term}:</b> {t.def}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null,
            )}
          </section>
        </div>
      )}
    </>
  )
}
