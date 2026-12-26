import { plural } from '../ranks/progress.ts'
import './discover.css'

/** The mark on a top drill: here, and on the drill's own page. */
export function TopDrillMark({ copies }: { copies?: number }) {
  return (
    <span className="top-drill" data-testid="top-drill">
      ★ Top drill{copies ? <span className="top-drill-n">· saved by {plural(copies, 'dancer')}</span> : null}
    </span>
  )
}
