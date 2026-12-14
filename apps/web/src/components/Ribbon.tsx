/** Six counts. Down beats sit low, up beats sit high, the current count is lit. */
export function Ribbon({ count, live = true }: { count: number; live?: boolean }) {
  return (
    <div className="ribbon" aria-hidden="true">
      <div className="ribbon-pips">
        {[1, 2, 3, 4, 5, 6].map((n) => (
        <span key={n} className={`pip ${n % 2 === 0 ? 'up' : 'down'} ${live && n === count ? 'now' : ''}`}>
          {n}
        </span>
        ))}
      </div>
      <span className="ribbon-key">
        <span>
          <i /> down beat = boom
        </span>
        <span>
          <i className="up" /> up beat = tick
        </span>
      </span>
    </div>
  )
}
