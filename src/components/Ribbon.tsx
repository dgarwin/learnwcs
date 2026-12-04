/** Six counts. Down beats sit low, up beats sit high, the current count is lit. */
export function Ribbon({ count, live = true }: { count: number; live?: boolean }) {
  return (
    <div className="ribbon" aria-hidden="true">
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <span key={n} className={`pip ${n % 2 === 0 ? 'up' : 'down'} ${live && n === count ? 'now' : ''}`}>
          {n}
        </span>
      ))}
      <span className="ribbon-key">
        <i className="up" /> up beat = clap
      </span>
    </div>
  )
}

export function GameIntro({ title, lines, onStart, sound = true }: { title: string; lines: string[]; onStart: () => void; sound?: boolean }) {
  return (
    <div className="step">
      <p className="eyebrow">Game</p>
      <h2>{title}</h2>
      <ul className="howto">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <div className="step-foot">
        {sound && <p className="muted small">Sound on helps. On iPhone, switch off silent mode.</p>}
        <button className="btn primary big" onClick={onStart}>
          Play
        </button>
      </div>
    </div>
  )
}

export function GameEnd({ title, lines, onAgain, onDone }: { title: string; lines: string[]; onAgain: () => void; onDone: () => void }) {
  return (
    <div className="step">
      <p className="eyebrow">Round over</p>
      <h2>{title}</h2>
      {lines.map((l) => (
        <p key={l} className="lede">
          {l}
        </p>
      ))}
      <div className="step-foot stack">
        <button className="btn primary" onClick={onDone}>
          Continue
        </button>
        <button className="btn" onClick={onAgain}>
          Play again
        </button>
      </div>
    </div>
  )
}
