import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { useCircuitDrillsInLibrary, useLibrary } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { filterLibrary, practiceOnly, tagsOf, titleOf, type KindFilter } from '../library/filter.ts'
import { TagChips } from '../library/TagChips.tsx'
import { StarButton } from '../library/StarButton.tsx'
import { ANY, filterByAssessment, recentOf, sortEntries, suggestions, type AssessQuery, type Recent, type SortBy } from '../library/assess.ts'
import { AssessFilters, RecentBadge, SuggestedMark } from '../library/AssessParts.tsx'
import { useRecents } from '../library/useRecents.ts'
import { plural } from '../ranks/progress.ts'
import { encodeMix, stepSeconds, type PracticePick } from './plan.ts'
import { track } from '../../analytics/activity.ts'
import { TUTORIAL_CIRCUIT } from '@8bit/shared'
import { useTutorialPending } from './tutorial.ts'
import './training.css'

const KIND_CHIPS: { id: KindFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'drill', label: 'Drills' },
  { id: 'circuit', label: 'Collections' },
]

/**
 * Practice: pick one or more drills and circuits from your library, in the
 * order you want them. Each drill shows how it felt the last time and when;
 * sort and filter by those. Start plays them all in one session through the
 * drill player, which saves it and lands on session done (where you rate them).
 */
export function Practice() {
  const navigate = useNavigate()
  const library = useLibrary()
  useCircuitDrillsInLibrary()
  const [picks, setPicks] = useState<PracticePick[]>([])
  // From Train's Saved collection: just collections, so one is easy to find.
  const [params] = useSearchParams()
  const [kind, setKind] = useState<KindFilter>(params.get('show') === 'collections' ? 'circuit' : 'all')
  const [q, setQ] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [sort, setSort] = useState<SortBy>('suggested')
  const [feel, setFeel] = useState<AssessQuery>(ANY)
  const rated = useRecents()
  const tutorial = useTutorialPending()

  const entries = practiceOnly(library.data ?? [])
  const sorted = sortEntries(filterByAssessment(filterLibrary(entries, { kind, tag, q }), feel, rated), sort, rated)
  // Not done yet: the tutorial comes first, and glows.
  const shown = tutorial ? [...sorted.filter((e) => e.id === TUTORIAL_CIRCUIT), ...sorted.filter((e) => e.id !== TUTORIAL_CIRCUIT)] : sorted
  // Spaced practice: the three most due, from everything you have (not just what's filtered).
  const suggested = new Set(suggestions(entries, rated))
  const byId = new Map(entries.map((e) => [e.id, e]))
  // Drills, not time: a collection counts as its drills.
  const drillCount = picks.reduce((n, p) => n + (p.kind === 'item' ? 1 : byId.get(p.id)?.circuit?.steps.length ?? 0), 0)

  const toggle = (e: LibraryEntry) => setPicks((ps) => {
    if (ps.some((p) => p.id === e.id)) return ps.filter((p) => p.id !== e.id)
    return [...ps, e.circuit ? { kind: 'circuit', id: e.id } : { kind: 'item', id: e.id, seconds: stepSeconds(e.item) }]
  })
  // The tutorial, not done yet: a tap on it starts it.
  const startTutorial = () => {
    track('practice_start', { drills: 0, circuits: 1 })
    void navigate(`/train/play?mix=${encodeURIComponent(encodeMix([{ kind: 'circuit', id: TUTORIAL_CIRCUIT }]))}`)
  }
  const start = () => {
    track('practice_start', { drills: picks.filter((p) => p.kind === 'item').length, circuits: picks.filter((p) => p.kind === 'circuit').length })
    void navigate(`/train/play?mix=${encodeURIComponent(encodeMix(picks))}`)
  }

  return (
    <Screen name="train-practice" title="Practice" back="/train">
      <label className="sr-only" htmlFor="practice-q">Search by name or tag</label>
      <input
        id="practice-q"
        className="input"
        type="search"
        placeholder="Search by name or #tag"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        data-testid="practice-search"
      />
      <div className="chip-row" role="group" aria-label="Show">
        {KIND_CHIPS.map((k) => (
          <button key={k.id} type="button" className="chip" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>{k.label}</button>
        ))}
      </div>
      <TagChips entries={entries} tag={tag} onTag={setTag} testid="practice-tags" />
      <AssessFilters sort={sort} onSort={setSort} query={feel} onQuery={setFeel} />

      <Status loading={library.isPending} error={library.error} />
      {tutorial && <b className="train-tutorial tutorial-text" data-testid="practice-tutorial-hint">Tap the tutorial to start it.</b>}
      <ul className="stack" style={{ gap: 8 }} data-testid="practice-list" aria-label="Your drills and collections">
        {shown.map((e) => {
          const at = picks.findIndex((p) => p.id === e.id)
          return <PickRow key={e.id} entry={e} order={at + 1} rated={recentOf(e, rated)} suggested={suggested.has(e.id)} glow={tutorial && e.id === TUTORIAL_CIRCUIT} onToggle={tutorial && e.id === TUTORIAL_CIRCUIT ? startTutorial : () => toggle(e)} />
        })}
      </ul>
      {library.data && shown.length === 0 && (
        <p className="muted" data-testid="practice-empty">
          {entries.length === 0
            ? <>Nothing to practice yet. <Link to="/library/add?for=train" className="inline-link">Add a drill</Link> to your library first.</>
            : 'Nothing matches. Try another word or tag.'}
        </p>
      )}

      <div className="grow" />
      <div className="practice-bar">
        <button type="button" className="btn btn-primary btn-block" disabled={picks.length === 0} onClick={start} data-testid="practice-start">
          {picks.length === 0 ? 'Pick something to start' : `Start · ${plural(drillCount, 'drill')}`}
        </button>
      </div>
    </Screen>
  )
}

function PickRow({ entry, order, rated, suggested, glow, onToggle }: {
  entry: LibraryEntry; order: number; rated?: Recent; suggested: boolean; glow?: boolean; onToggle: () => void
}) {
  const title = titleOf(entry)
  const c = entry.circuit
  const tags = tagsOf(entry).slice(0, 2).map((t) => `#${t}`)
  const meta = c
    ? [`Collection · ${plural(c.steps.length, 'drill')}`, ...tags].join(' · ')
    : ['Drill', ...tags].join(' · ')
  const on = order > 0
  return (
    <li className={`lib-row ${c ? 'lib-row-circuit' : 'lib-row-item'}${on ? ' pick-on' : ''}${glow ? ' tutorial-glow' : ''}`} data-testid={`pick-${entry.id}`}>
      <button type="button" className="pick-toggle" aria-pressed={on} onClick={onToggle}>
        <span className="pick-check" aria-hidden="true">{on ? order : ''}</span>
        <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
          <b className="lib-title">{title}</b>
          <span className="muted lib-meta">{meta}</span>
          <span className="row badge-row">
            {suggested && <SuggestedMark testid={`suggested-${entry.id}`} />}
            <RecentBadge r={rated} testid={`feel-${entry.id}`} />
          </span>
        </span>
      </button>
      <StarButton id={entry.id} title={title} on={!!entry.starred} />
    </li>
  )
}
