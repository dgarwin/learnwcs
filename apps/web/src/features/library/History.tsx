// A drill's practice history: every time you rated it and what you wrote, newest
// first. Never when it's "due": nothing is ever due. Yours on your drill
// pages; a friend's on their drills and studio, when they choose to share it.
import { useMemo, useState } from 'react'
import { isQuickDrill, type AssessmentDoc, type DrillNote } from '@8bit/shared'
import { useAssessments, useDrillNotes, useFriendHistory, useMySessions } from '../../data/hooks.ts'
import { RATING_LABEL, daysAgo } from './assess.ts'

const SHOWN = 8

type Row = { at: string; rating?: AssessmentDoc['rating']; note?: string; goal?: string; tags?: readonly string[] }
/** Quick practice, each time: the goal and key tags chosen then. */
type Chosen = { at: string; goal?: string; tags?: readonly string[] }

/** Ratings and your notes, joined by session, newest first. A note with no rating of its own still shows. */
function historyOf(a: AssessmentDoc | undefined, notes: readonly DrillNote[] = [], goals: readonly Chosen[] = []) {
  const history = a ? a.history ?? [{ rating: a.rating, at: a.at }] : []
  const rows = new Map<string, Row>()
  for (const h of history) rows.set(h.at, { at: h.at, rating: h.rating })
  for (const n of notes) rows.set(n.at, { ...rows.get(n.at), at: n.at, note: n.text })
  for (const g of goals) rows.set(g.at, { ...rows.get(g.at), at: g.at, goal: g.goal, tags: g.tags })
  return { rows: [...rows.values()].sort((x, y) => y.at.localeCompare(x.at)) }
}

export function HistoryCard({ title, a, notes, goals, testid }: { title: string; a?: AssessmentDoc; notes?: readonly DrillNote[]; goals?: readonly Chosen[]; testid: string }) {
  const { rows } = historyOf(a, notes, goals)
  const [all, setAll] = useState(false)
  const shown = all ? rows : rows.slice(0, SHOWN)
  return (
    <section className="card stack history-card" aria-label={title} data-testid={testid}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
        <h3 className="history-head">{title}</h3>
      </div>
      <ol className="history-list">
        {shown.map((h) => (
          <li key={h.at} className={`history-row${h.rating ? ` rating-${h.rating}` : ''}${h.note ? ' has-note' : ''}`}>
            {h.rating ? <b>{RATING_LABEL[h.rating]}</b> : <b className="muted">Not rated</b>}
            <span className="muted">{daysAgo(h.at)}</span>
            {h.goal && <p className="history-note history-goal" data-testid={`${testid}-goal`}><b>Goal:</b> {h.goal}</p>}
            {h.note && <p className="history-note" data-testid={`${testid}-note`}><b>Notes:</b> {h.note}</p>}
            {h.tags && h.tags.length > 0 && (
              <ul className="tag-list history-tags" aria-label="Working on" data-testid={`${testid}-tags`}>
                {h.tags.map((t) => <li key={t} className="tag">#{t}</li>)}
              </ul>
            )}
          </li>
        ))}
      </ol>
      {rows.length > SHOWN && (
        <button type="button" className="btn" onClick={() => setAll((x) => !x)} data-testid={`${testid}-all`}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  )
}

/** Your history with a drill, and what you wrote each time, once there's any. */
export function MyDrillHistory({ itemId }: { itemId: string }) {
  const a = useAssessments().data?.[itemId]
  const notes = useDrillNotes(itemId).data
  // Quick practice: each time's goal and tags are on its session.
  const sessions = useMySessions()
  const goals = useMemo(() => isQuickDrill(itemId)
    ? (sessions.data ?? []).filter((s) => (s.note || s.tags?.length) && s.items.includes(itemId)).map((s) => ({ at: s.startedAt, goal: s.note, tags: s.tags }))
    : [], [itemId, sessions.data])
  return a || notes?.length || goals.length ? <HistoryCard title="Your history" a={a} notes={notes} goals={goals} testid="history-mine" /> : null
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
