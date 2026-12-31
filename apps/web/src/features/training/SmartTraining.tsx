import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { SMART_ASK_MAX, type SmartFeel, type SmartFilters } from '@8bit/shared'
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
 * Smart practice: say what you want to practice (140 characters) and the
 * filters fill in (the API's model, smart/prompt.ts, or a word match). The
 * filters, the same as the Library's, can always be set by hand. Listed, best
 * first: your library's top few ticked (Settings > Smart practice) and one
 * more, and one new drill from Discover (smartList); Show more adds more of
 * each. OK starts the ticked ones. What was asked, filled in and started is
 * kept, and a skip in the session makes that drill rank lower next time
 * (?smart=<pickId> on the player).
 */
export function SmartTraining() {
  const library = useLibrary()
  const discover = useDiscoverDrills()
  const skips = useSmartSkips()
  const rated = useRecents()
  const pick = useSmartPick()
  const start = useSmartPick()
  const navigate = useNavigate()
  const [prefs] = useSmartPrefs()
  // The tutorial, not done yet: tips pop up, each next step glows, and the ask is written for you.
  const tutorial = useTutorialPending()
  const [askTouched, setAskTouched] = useState(false)
  const [typed, setAsk] = useState('')
  const ask = tutorial && !askTouched ? 'the tutorial' : typed
  const [filters, setFiltersRaw] = useState<SmartFilters>(NO_FILTERS)
  const [filled, setFilled] = useState<{ pickId: string; why?: string; how?: string } | null>(null)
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
  const fromLibrary = ranked(ours, filters, rated, skips.data ?? {}, mine)
  const fromDiscover = ranked(fresh, filters, rated, skips.data ?? {})
  const { shown, ticked: top, hasMore } = smartList(fromLibrary, fromDiscover, prefs.picks, more)
  const picked = ticked ?? top
  const pickedDrills = shown.filter((d) => picked.includes(d.id))
  const loaded = !!library.data && !!discover.data && !!skips.data

  const fill = async (e: FormEvent) => {
    e.preventDefault()
    const text = ask.trim()
    if (!text) return
    const tags = [...counts.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)).slice(0, 200)
    const res = await pick.mutateAsync({ mode: 'ask', source: 'both', ask: text, tags }).catch(() => null)
    if (!res) return
    // Tags only: how drills felt shows on each, and ranks them, but isn't a filter.
    setFilters({ tags: res.filters.tags, feel: [] })
    setFilled({ pickId: res.pickId, why: res.why, how: res.how })
  }
  const go = async () => {
    if (pickedDrills.length === 0) return
    const given = pickedDrills.map((d) => ({ id: d.id, title: d.item.title, from: d.from }))
    // The record is for tuning later: the session doesn't wait long on it.
    const res = await start.mutateAsync({ mode: 'start', source: 'both', ...(filled ? { pickId: filled.pickId } : {}), filters, shown: shown.length, given }).catch(() => null)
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

  const any = filters.tags.length + filters.feel.length > 0
  return (
    <Screen name="train-smart" title="Smart practice" back="/train">
      <form className="smart-form" onSubmit={(e) => void fill(e)} data-testid="smart-form">
        <div className="row smart-ask-row">
          <textarea
            className="input smart-ask grow"
            rows={2}
            value={ask}
            maxLength={SMART_ASK_MAX}
            aria-label="What do you want to practice?"
            placeholder={'What do you want to practice?\ne.g. my anchor, or timing drills I find hard'}
            onChange={(e) => { setAskTouched(true); setAsk(e.target.value.replace(/\n/g, ' ')) }}
            // Enter searches, as in a one-line box.
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }}
            data-testid="smart-ask"
          />
          <button type="submit" className={`btn smart-fill${tutorial && !filled ? ' tutorial-glow' : ''}`} disabled={pick.isPending || !ask.trim()} aria-label={pick.isPending ? 'Filling in the filters' : 'Fill in the filters'} data-testid="smart-fill">
            <Icon name="search" size={24} />
          </button>
        </div>
        {/* Near the limit: how many are left. */}
        {ask.length > SMART_ASK_MAX - 40 && <span className="muted smart-count" data-testid="smart-count">{ask.length}/{SMART_ASK_MAX}</span>}
        {pick.isError && <p role="alert" className="muted">Couldn’t fill in the filters just now. Try again, or pick tags yourself.</p>}
        {filled && (filled.why || !any) && <p className="smart-why muted" data-testid="smart-why">{filled.why ?? 'Nothing matched what you wrote. Pick tags below.'}</p>}
      </form>
      <div className="smart-filters" data-testid="smart-filters" data-filled={filled ? 'yes' : undefined}>
        <TagsPick counts={counts} tags={filters.tags} onTags={(tags) => setFilters({ ...filters, tags })} testid="smart-tags" />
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
            <button type="button" className={`btn btn-primary btn-block${tutorial && filled ? ' tutorial-glow' : ''}`} disabled={pickedDrills.length === 0 || start.isPending} onClick={() => void go()} data-testid="smart-start">
              {pickedDrills.length === 0 ? 'Tick a drill to start' : `OK, practice ${pickedDrills.length === 1 ? 'this drill' : `these ${pickedDrills.length}`}`}
            </button>
          </div>
        </>
      )}
      {tutorial && (filled
        ? <TutorialTips step="filled" tips={['The tags filled in from what you wrote. You can change them any time.', 'The best drills for you are ticked: due ones and hard ones first.', 'Tap OK to practice.']} />
        : <TutorialTips step="ask" tips={['Smart practice picks the right drills for you.', 'Say what you want to practice, in your own words. We wrote one for you.', 'Tap the search button.']} />)}
    </Screen>
  )
}
