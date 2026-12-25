import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { useCircuitDrillsInLibrary, useLibrary } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { filterLibrary, practiceOnly, tagsOf, titleOf, type KindFilter } from '../library/filter.ts'
import { ANY, filterByAssessment, recentOf, sortEntries, suggestions, type AssessQuery, type Recent, type SortBy } from '../library/assess.ts'
import { AssessFilters, RecentBadge, SuggestedMark } from '../library/AssessParts.tsx'
import { useRecents } from '../library/useRecents.ts'
import { plural } from '../ranks/progress.ts'
import { clampStep, encodeMix, lengthLabel, roughMinutes, stepSeconds, type PracticePick } from './plan.ts'
import { track } from '../../analytics/activity.ts'
import './training.css'

const KIND_CHIPS: { id: KindFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'drill', label: 'Drills' },
  { id: 'circuit', label: 'Collections' },
]
/** Drill lengths move in half minutes: fine enough, and quick to tap. */
const NUDGE = 30

/**
 * Practice: pick one or more drills and circuits from your library, in the
 * order you want them, and set how long each drill runs (a circuit runs at its
 * own step lengths). Each drill shows how it felt the last time and when;
 * sort and filter by those. Start plays them all in one session through the
 * drill player, which saves it and lands on session done (where you rate them).
 */
export function Practice() {
  const navigate = useNavigate()
  const library = useLibrary()
  useCircuitDrillsInLibrary()
  const [picks, setPicks] = useState<PracticePick[]>([])
  const [kind, setKind] = useState<KindFilter>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortBy>('suggested')
  const [feel, setFeel] = useState<AssessQuery>(ANY)
  const rated = useRecents()

  const entries = practiceOnly(library.data ?? [])
  const shown = sortEntries(filterByAssessment(filterLibrary(entries, { kind, tag: null, q }), feel, rated), sort, rated)
  // Spaced practice: the three most due, from everything you have (not just what's filtered).
  const suggested = new Set(suggestions(entries, rated))
  const byId = new Map(entries.map((e) => [e.id, e]))
  const total = picks.reduce((s, p) => s + (p.kind === 'item' ? p.seconds : byId.get(p.id)?.circuit?.totalSec ?? 0), 0)

  const toggle = (e: LibraryEntry) => setPicks((ps) => {
    if (ps.some((p) => p.id === e.id)) return ps.filter((p) => p.id !== e.id)
    return [...ps, e.circuit ? { kind: 'circuit', id: e.id } : { kind: 'item', id: e.id, seconds: stepSeconds(e.item) }]
  })
  const nudge = (id: string, by: number) => setPicks((ps) => ps.map((p) => (p.id === id && p.kind === 'item' ? { ...p, seconds: clampStep(Math.max(NUDGE, p.seconds + by)) } : p)))
  const start = () => {
    track('practice_start', { drills: picks.filter((p) => p.kind === 'item').length, circuits: picks.filter((p) => p.kind === 'circuit').length, seconds: total })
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
      <AssessFilters sort={sort} onSort={setSort} query={feel} onQuery={setFeel} />

      <Status loading={library.isPending} error={library.error} />
      <ul className="stack" style={{ gap: 8 }} data-testid="practice-list" aria-label="Your drills and collections">
        {shown.map((e) => {
          const at = picks.findIndex((p) => p.id === e.id)
          return <PickRow key={e.id} entry={e} order={at + 1} pick={picks[at]} rated={recentOf(e, rated)} suggested={suggested.has(e.id)} onToggle={() => toggle(e)} onNudge={(by) => nudge(e.id, by)} />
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
          {picks.length === 0 ? 'Pick something to start' : `Start · ${plural(picks.length, 'thing')} · ${roughMinutes(total)}`}
        </button>
      </div>
    </Screen>
  )
}

function PickRow({ entry, order, pick, rated, suggested, onToggle, onNudge }: {
  entry: LibraryEntry; order: number; pick?: PracticePick; rated?: Recent; suggested: boolean; onToggle: () => void; onNudge: (by: number) => void
}) {
  const title = titleOf(entry)
  const c = entry.circuit
  const tags = tagsOf(entry).slice(0, 2).map((t) => `#${t}`)
  const meta = c
    ? [`Collection · ${plural(c.steps.length, 'drill')} · ${roughMinutes(c.totalSec)}`, ...tags].join(' · ')
    : ['Drill', ...tags].join(' · ')
  const on = order > 0
  return (
    <li className={`lib-row ${c ? 'lib-row-circuit' : 'lib-row-item'}${on ? ' pick-on' : ''}`} data-testid={`pick-${entry.id}`}>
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
      {pick?.kind === 'item' && (
        <div className="row pick-len-row">
          <span className="muted grow">How long?</span>
          <button type="button" className="icon-btn" aria-label={`Less time for ${title}`} onClick={() => onNudge(-NUDGE)}>−</button>
          <b className="step-len" data-testid={`pick-${entry.id}-len`}>{lengthLabel(pick.seconds)}</b>
          <button type="button" className="icon-btn" aria-label={`More time for ${title}`} onClick={() => onNudge(NUDGE)}>+</button>
        </div>
      )}
    </li>
  )
}
