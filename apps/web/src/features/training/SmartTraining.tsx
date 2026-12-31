import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { type SmartFeel, type SmartFilters } from '@8bit/shared'
import { useDiscoverDrills, useLibrary, useSmartPick, useSmartSkips } from '../../data/hooks.ts'
import { track } from '../../analytics/activity.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { RATING_LABEL } from '../library/assess.ts'
import { TagsPick } from '../library/LibraryControls.tsx'
import { Icon } from '../../pixel/icons.tsx'
import { practiceOnly } from '../library/filter.ts'
import { useRecents } from '../library/useRecents.ts'
import { encodeMix, stepSeconds } from './plan.ts'
import { NO_FILTERS, discoverDrills, feelOf, libraryDrills, ranked, smartList } from './smartPick.ts'
import { useSmartPrefs } from './smartPrefs.ts'
import { useTutorialPending } from './tutorial.ts'
import { TutorialTips } from './TutorialTips.tsx'
import './smart.css'

const FEEL_LABEL: Record<SmartFeel, string> = { ...RATING_LABEL, new: 'New' }

/**
 * Smart practice: pick tags (the Library's picker), or none. Listed, best
 * first: some of your library's drills, the top three ticked, and some new
 * ones from Discover (smartList; how many, and which come first, are
 * Settings > Smart practice, the gear); Show more adds more of each. OK starts the ticked ones. What was picked and started is
 * kept, and a skip in the session makes that drill rank lower next time
 * (?smart=<pickId> on the player).
 */
export function SmartTraining() {
  const library = useLibrary()
  const discover = useDiscoverDrills()
  const skips = useSmartSkips()
  const rated = useRecents()
  const start = useSmartPick()
  const navigate = useNavigate()
  const [prefs] = useSmartPrefs()
  // The tutorial, not done yet: tips pop up, OK glows, and #tutorial is picked for you.
  const tutorial = useTutorialPending()
  // Picked by hand; null: none (the tutorial's, while it waits).
  const [chosen, setFiltersRaw] = useState<SmartFilters | null>(null)
  const filters: SmartFilters = chosen ?? (tutorial ? { tags: ['tutorial'], feel: [] } : NO_FILTERS)
  const [more, setMore] = useState(0)
  // Ticked by hand; null: the top ones.
  const [ticked, setTicked] = useState<string[] | null>(null)
  const setFilters = (f: SmartFilters) => { setFiltersRaw(f); setTicked(null); setMore(0) }

  const mine = useMemo(() => practiceOnly(library.data ?? []), [library.data])
  const ours = useMemo(() => libraryDrills(mine), [mine])
  const fresh = useMemo(() => discoverDrills(discover.data ?? [], new Set(mine.map((e) => e.id))), [discover.data, mine])
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of [...ours, ...fresh]) for (const t of d.tags) m.set(t, (m.get(t) ?? 0) + 1)
    return m
  }, [ours, fresh])
  const prefer = { difficulty: prefs.difficulty, age: prefs.age }
  const fromLibrary = ranked(ours, filters, rated, skips.data ?? {}, mine, undefined, prefer)
  const fromDiscover = ranked(fresh, filters, rated, skips.data ?? {}, [], undefined, prefer)
  const { shown, ticked: top, hasMore } = smartList(fromLibrary, fromDiscover, prefs, more)
  const picked = ticked ?? top
  const pickedDrills = shown.filter((d) => picked.includes(d.id))
  const loaded = !!library.data && !!discover.data && !!skips.data

  const go = async () => {
    if (pickedDrills.length === 0) return
    const given = pickedDrills.map((d) => ({ id: d.id, title: d.item.title, from: d.from }))
    // The record is for tuning later: the session doesn't wait long on it.
    const res = await start.mutateAsync({ mode: 'start', source: 'both', filters, shown: shown.length, given }).catch(() => null)
    track('practice_start', { drills: given.length, circuits: 0 })
    const mix = encodeMix(pickedDrills.map((d) => ({ kind: 'item', id: d.id, seconds: stepSeconds(d.item) })))
    navigate(`/train/play?mix=${encodeURIComponent(mix)}${res ? `&smart=${encodeURIComponent(res.pickId)}` : ''}`)
  }
  const toggleDrill = (id: string) => setTicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])

  if (!loaded) {
    return (
      <Screen name="train-smart" title="Smart practice" back="/train">
        <Status loading={!library.error && !discover.error && !skips.error} error={library.error ?? discover.error ?? skips.error} />
      </Screen>
    )
  }

  return (
    <Screen name="train-smart" title="Smart practice" back="/train">
      <div className="row smart-filters" data-testid="smart-filters">
        <div className="grow"><TagsPick counts={counts} tags={filters.tags} onTags={(tags) => setFilters({ ...filters, tags })} testid="smart-tags" /></div>
        <Link to="/settings/smart?from=smart" className="btn smart-gear" aria-label="Smart practice settings" data-testid="smart-settings">
          <Icon name="settings" size={24} />
        </Link>
      </div>

      {shown.length === 0 ? (
        <div className="stack smart-empty" data-testid="smart-none">
          {ours.length + fresh.length === 0
            ? <p>Save a drill first, or find one on Discover.</p>
            : <p>No drills fit these filters. Try fewer.</p>}
          {ours.length + fresh.length === 0 && <Link to="/library/add?for=train" className="btn btn-block">Add a drill</Link>}
        </div>
      ) : (
        <>
          <ol className="smart-picks" data-testid="smart-picks">
            {shown.map((d) => {
              const on = picked.includes(d.id)
              const feel = feelOf(d.id, rated)
              return (
                <li key={d.id}>
                  <button type="button" role="checkbox" aria-checked={on} className={`smart-pick${on ? ' is-on' : ''}`} onClick={() => toggleDrill(d.id)} data-testid={`smart-pick-${d.id}`}>
                    <span className="lib-check" aria-hidden="true">{on ? '✓' : ''}</span>
                    <span className="smart-pick-name">
                      <b>{d.item.title}</b>
                      {d.tags.length > 0 && <small className="muted">{d.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}</small>}
                    </span>
                    {d.from === 'discover' ? <span className="smart-new">New</span> : <span className={`feel smart-feel feel-${feel === 'new' ? 'none' : feel}`}>{FEEL_LABEL[feel]}</span>}
                  </button>
                </li>
              )
            })}
          </ol>
          {hasMore && <button type="button" className="btn btn-block" onClick={() => setMore(more + 1)} data-testid="smart-more">Show more</button>}
          <div className="smart-go">
            <button type="button" className={`btn btn-primary btn-block${tutorial ? ' tutorial-glow' : ''}`} disabled={pickedDrills.length === 0 || start.isPending} onClick={() => void go()} data-testid="smart-start">
              {pickedDrills.length === 0 ? 'Tick a drill to start' : `OK, practice ${pickedDrills.length === 1 ? 'this drill' : `these ${pickedDrills.length}`}`}
            </button>
          </div>
        </>
      )}
      {tutorial && <TutorialTips step="smart" tips={['Smart practice picks the right drills for you: hard ones, and ones you haven’t done in a while, first.', 'Tags narrow it down. We picked #tutorial for you.', 'Tap OK to practice.']} />}
    </Screen>
  )
}
