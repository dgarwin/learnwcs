// A drill's practice history: every time you rated it, newest first, and when
// spaced practice (srs.ts) says it's next worth doing. Yours on your drill
// pages; a friend's on their drills and studio, when they choose to share it.
import { srs, type AssessmentDoc } from '@8bit/shared'
import { useAssessments, useFriendHistory } from '../../data/hooks.ts'
import { RATING_LABEL, daysAgo, dueLine } from './assess.ts'

const SHOWN = 8

function historyOf(a: AssessmentDoc) {
  const history = a.history ?? [{ rating: a.rating, at: a.at }]
  const s = a.due ? { due: a.due } : srs.replay(history)
  return { history: [...history].reverse(), due: s?.due }
}

export function HistoryCard({ title, a, testid }: { title: string; a: AssessmentDoc; testid: string }) {
  const { history, due } = historyOf(a)
  return (
    <section className="card stack history-card" aria-label={title} data-testid={testid}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
        <h3 className="history-head">{title}</h3>
        {due && <span className="muted" data-testid={`${testid}-due`}>{dueLine(due)}</span>}
      </div>
      <ol className="history-list">
        {history.slice(0, SHOWN).map((h) => (
          <li key={h.at} className={`history-row rating-${h.rating}`}>
            <b>{RATING_LABEL[h.rating]}</b>
            <span className="muted">{daysAgo(h.at)}</span>
          </li>
        ))}
      </ol>
      {history.length > SHOWN && <small className="muted">and {history.length - SHOWN} more</small>}
    </section>
  )
}

/** Your history with a drill, once you've rated it. */
export function MyDrillHistory({ itemId }: { itemId: string }) {
  const a = useAssessments().data?.[itemId]
  return a ? <HistoryCard title="Your history" a={a} testid="history-mine" /> : null
}

/** A friend's history with one of their drills, if they share it. */
export function FriendDrillHistory({ uid, name, itemId }: { uid: string; name: string; itemId: string }) {
  const a = useFriendHistory(uid).data?.[itemId]
  return a ? <HistoryCard title={`${name}’s history`} a={a} testid="history-friend" /> : null
}

/** On a friend's studio: the drills of theirs they've practised most recently, if they share it. */
export function FriendPractice({ uid, name, titles }: { uid: string; name: string; titles: ReadonlyMap<string, string> }) {
  const h = useFriendHistory(uid).data
  if (!h) return null
  const rows = Object.entries(h)
    .filter(([id]) => titles.has(id))
    .sort(([, a], [, b]) => b.at.localeCompare(a.at))
    .slice(0, 5)
  if (rows.length === 0) return null
  return (
    <section className="card stack history-card" aria-label={`${name}’s practice`} data-testid="friend-practice">
      <h3 className="history-head">{name}’s practice</h3>
      <ol className="history-list">
        {rows.map(([id, a]) => (
          <li key={id} className={`history-row rating-${a.rating}`}>
            <span className="grow">{titles.get(id)}</span>
            <b>{RATING_LABEL[a.rating]}</b>
            <span className="muted">{daysAgo(a.at)} · {(a.history?.length ?? 1)}×</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
