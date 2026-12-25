// The small pieces for drill ratings: the badge on a row, the sort and filter
// selects for Practice and Library, and the three buttons you rate with.
import type { Assessment, AssessmentDoc } from '@8bit/shared'
import type { SessionDoc } from '@8bit/shared'
import { useId } from 'react'
import { useAssessments } from '../../data/hooks.ts'
import '../training/training.css'
import {
  assessLine, recentLine, sessionFeel, FEEL_LABEL, FEELS, RATING_LABEL, RATINGS, SORT_LABEL, SORTS,
  type AssessQuery, type FeelFilter, type Recent, type SortBy,
} from './assess.ts'

/** "Hard · Dec 13", coloured by how it felt; "Not rated yet" when you haven't said. */
export function FeelBadge({ a, testid }: { a: AssessmentDoc | undefined; testid?: string }) {
  if (!a) return <span className="feel feel-none" data-testid={testid}>Not rated yet</span>
  return <span className={`feel feel-${a.rating}`} data-testid={testid}>{assessLine(a)}</span>
}

/** How a session felt, from the ratings you gave its drills then: "Easy", or "2 Easy" "1 Hard" for a circuit. */
export function SessionFeel({ s, testid }: { s: Pick<SessionDoc, 'startedAt' | 'items'>; testid?: string }) {
  const rated = useAssessments()
  const feel = sessionFeel(s, rated.data ?? {})
  if (!feel.length) return null
  const one = feel.length === 1 && feel[0].n === 1
  return (
    <span className="row session-feel" style={{ gap: 4, flexWrap: 'wrap' }} data-testid={testid}>
      {feel.map((f) => (
        <span key={f.rating} className={`feel feel-${f.rating}`}>{one ? RATING_LABEL[f.rating] : `${f.n} ${RATING_LABEL[f.rating]}`}</span>
      ))}
    </span>
  )
}

/** The mark on the three suggested rows: a pixel star and "Suggested". */
export function SuggestedMark({ testid }: { testid?: string }) {
  return (
    <span className="suggest-mark" data-testid={testid} title="Suggested: due for practice">
      <svg width="12" height="12" viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
        <path d="M3 0h1v2h3v1H5v1h1v3H5V6H2v1H1V4h1V3H0V2h3z" fill="currentColor" />
      </svg>
      Suggested
    </span>
  )
}

/** A row's line: "Hard · 3 days ago" coloured by how it felt, "Done yesterday", or "Not done yet". */
export function RecentBadge({ r, testid }: { r: Recent | undefined; testid?: string }) {
  if (!r) return <span className="feel feel-none" data-testid={testid}>Not done yet</span>
  return <span className={`feel feel-${r.rating ?? 'none'}`} data-testid={testid}>{recentLine(r)}</span>
}


/** Sort (by date added, when you last did it, difficulty or name) and difficulty: two selects in a row. */
export function AssessFilters({ sort, onSort, query, onQuery }: {
  sort: SortBy
  onSort: (s: SortBy) => void
  query: AssessQuery
  onQuery: (q: AssessQuery) => void
}) {
  const id = useId()
  return (
    <div className="assess-filters" data-testid="assess-filters">
      <label className="assess-field" htmlFor={`${id}-sort`}>
        <span>Sort</span>
        <select id={`${id}-sort`} className="input" value={sort} onChange={(e) => onSort(e.target.value as SortBy)} data-testid="sort-by">
          {SORTS.map((s) => <option key={s} value={s}>{SORT_LABEL[s]}</option>)}
        </select>
      </label>
      <label className="assess-field" htmlFor={`${id}-feel`}>
        <span>Difficulty</span>
        <select id={`${id}-feel`} className="input" value={query.feel} onChange={(e) => onQuery({ ...query, feel: e.target.value as FeelFilter })} data-testid="filter-feel">
          {FEELS.map((f) => <option key={f} value={f}>{FEEL_LABEL[f]}</option>)}
        </select>
      </label>
    </div>
  )
}

/** Easy, Just right, Hard: one tap rates the drill. */
export function RateButtons({ title, value, disabled, onRate }: {
  title: string
  value: Assessment | undefined
  disabled?: boolean
  onRate: (r: Assessment) => void
}) {
  return (
    <div className="rate-row" role="group" aria-label={`How did ${title} feel?`}>
      {RATINGS.map((r) => (
        <button
          key={r}
          type="button"
          className={`chip rate-${r}`}
          aria-pressed={value === r}
          disabled={disabled}
          onClick={() => onRate(r)}
        >
          {RATING_LABEL[r]}
        </button>
      ))}
    </div>
  )
}
