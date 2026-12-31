import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { SMART_ASK_MAX, SMART_FEELS, isSpecialTag, type SmartFeel, type SmartFilters, type SmartSource } from '@8bit/shared'
import { useDiscoverDrills, useLibrary, useSmartPick, useSmartSkips } from '../../data/hooks.ts'
import { track } from '../../analytics/activity.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { RATING_LABEL } from '../library/assess.ts'
import { practiceOnly } from '../library/filter.ts'
import { useRecents } from '../library/useRecents.ts'
import { encodeMix, stepSeconds } from './plan.ts'
import { NO_FILTERS, discoverDrills, feelOf, libraryDrills, ranked, tagOptions } from './smartPick.ts'
import { useSmartPrefs } from './smartPrefs.ts'
import { useTutorialPending } from './tutorial.ts'
import { TutorialTips } from './TutorialTips.tsx'
import './smart.css'

const FEEL_LABEL: Record<SmartFeel, string> = { ...RATING_LABEL, new: 'New' }

/**
 * Smart practice: from your library or new drills (Discover); say what you
 * want to practice (140 characters) and the filters fill in (the API's model,
 * smart/prompt.ts, or a word match). The filters can always be set by hand.
 * The drills that fit are listed best first, the top few ticked
 * (Settings > Smart practice); OK starts them. What was asked, filled in and
 * started is kept, and a skip in the session makes that drill rank lower next
 * time (?smart=<pickId> on the player).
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
  const [chosen, setSource] = useState<SmartSource | null>(null)
  const source: SmartSource | null = prefs.from === 'ask' ? chosen : prefs.from
  const [typed, setAsk] = useState('')
  const ask = tutorial && !askTouched ? 'the tutorial' : typed
  const [filters, setFiltersRaw] = useState<SmartFilters>(NO_FILTERS)
  const [filled, setFilled] = useState<{ pickId: string; why?: string; how?: string } | null>(null)
  // Ticked by hand; null: the top ones.
  const [ticked, setTicked] = useState<string[] | null>(null)
  const setFilters = (f: SmartFilters) => { setFiltersRaw(f); setTicked(null) }

  const mine = useMemo(() => practiceOnly(library.data ?? []), [library.data])
  const fresh = useMemo(() => discoverDrills(discover.data ?? [], new Set(mine.map((e) => e.id))), [discover.data, mine])
  const pool = source === 'discover' ? fresh : libraryDrills(mine)
  const list = ranked(pool, filters, rated, skips.data ?? {}, mine)
  const options = tagOptions(pool)
  const picked = ticked ?? list.slice(0, prefs.picks).map((d) => d.id)
  const pickedDrills = list.filter((d) => picked.includes(d.id))
  const loaded = !!library.data && !!discover.data && !!skips.data

  const fill = async (e: FormEvent) => {
    e.preventDefault()
    const text = ask.trim()
    if (!text || !source) return
    const res = await pick.mutateAsync({ mode: 'ask', source, ask: text, tags: options.slice(0, 200) }).catch(() => null)
    if (!res) return
    setFilters(res.filters)
    setFilled({ pickId: res.pickId, why: res.why, how: res.how })
  }
  const go = async () => {
    if (!source || pickedDrills.length === 0) return
    const given = pickedDrills.map((d) => ({ id: d.id, title: d.item.title, from: d.from }))
    // The record is for tuning later: the session doesn't wait long on it.
    const res = await start.mutateAsync({ mode: 'start', source, ...(filled ? { pickId: filled.pickId } : {}), filters, shown: list.length, given }).catch(() => null)
    track('practice_start', { drills: given.length, circuits: 0 })
    const mix = encodeMix(pickedDrills.map((d) => ({ kind: 'item', id: d.id, seconds: stepSeconds(d.item) })))
    navigate(`/train/play?mix=${encodeURIComponent(mix)}${res ? `&smart=${encodeURIComponent(res.pickId)}` : ''}`)
  }
  const toggleTag = (t: string) => setFilters({ ...filters, tags: filters.tags.includes(t) ? filters.tags.filter((x) => x !== t) : [...filters.tags, t] })
  const toggleFeel = (f: SmartFeel) => setFilters({ ...filters, feel: filters.feel.includes(f) ? filters.feel.filter((x) => x !== f) : [...filters.feel, f] })
  const toggleDrill = (id: string) => setTicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])

  if (!loaded) {
    return (
      <Screen name="train-smart" title="Smart practice" back="/train">
        <Status loading={!library.error && !discover.error && !skips.error} error={library.error ?? discover.error ?? skips.error} />
      </Screen>
    )
  }

  if (!source) {
    return (
      <Screen name="train-smart" title="Smart practice" back="/train">
        <p className="smart-q"><b>Which drills?</b></p>
        <div className="train-ways">
          <button type="button" className={`train-way${tutorial ? ' tutorial-glow' : ''}`} onClick={() => setSource('library')} data-testid="smart-library">
            <h2><Icon name="book" size={28} />My library</h2>
            <p>Drills you’ve saved.</p>
          </button>
          <button type="button" className="train-way" onClick={() => setSource('discover')} data-testid="smart-discover">
            <h2><Icon name="star" size={28} />New drills</h2>
            <p>Drills other dancers shared.</p>
          </button>
        </div>
        {tutorial && <TutorialTips step="source" tips={['Smart practice picks the right drills for you.', 'Start with My library: the drills you’ve saved.']} />}
      </Screen>
    )
  }

  const any = filters.tags.length + filters.feel.length > 0
  return (
    <Screen name="train-smart" title="Smart practice" back="/train">
      <form className="stack" style={{ gap: 8 }} onSubmit={(e) => void fill(e)} data-testid="smart-form">
        <label className="stack" style={{ gap: 4 }}>
          <b className="smart-q">What do you want to practice?</b>
          <textarea
            className="input smart-ask"
            rows={2}
            value={ask}
            maxLength={SMART_ASK_MAX}
            placeholder="e.g. my anchor, or the timing drills I find hard"
            onChange={(e) => { setAskTouched(true); setAsk(e.target.value) }}
            data-testid="smart-ask"
          />
        </label>
        <div className="row smart-ask-foot">
          <span className="muted grow" style={{ fontSize: 13 }}>
            From {source === 'discover' ? 'new drills' : 'your library'}.{' '}
            {prefs.from === 'ask' && <button type="button" className="link-button" onClick={() => { setSource(null); setFilters(NO_FILTERS); setFilled(null) }} data-testid="smart-change">Change</button>}
          </span>
          <span className="muted" style={{ fontSize: 13 }} data-testid="smart-count">{ask.length}/{SMART_ASK_MAX}</span>
        </div>
        {pick.isError && <p role="alert" className="muted">Couldn’t fill in the filters just now. Try again, or set them yourself.</p>}
        <button type="submit" className={`btn btn-block${tutorial && !filled ? ' tutorial-glow' : ''}`} disabled={pick.isPending || !ask.trim()} data-testid="smart-fill">
          {pick.isPending ? 'Filling in…' : 'Fill in the filters'}
        </button>
      </form>

      <section className="stack smart-filters" aria-labelledby="smart-filters-h" data-testid="smart-filters">
        <div className="row">
          <b id="smart-filters-h" className="grow">Filters</b>
          {any && <button type="button" className="link-button" onClick={() => { setFilters(NO_FILTERS); setFilled(null) }} data-testid="smart-clear">Clear</button>}
        </div>
        {filled && <p className="smart-why muted" data-testid="smart-why">{filled.why ?? (any ? 'Filled in from what you wrote.' : 'Nothing matched what you wrote. Pick filters below.')}</p>}
        <div className="smart-chips" role="group" aria-label="Tags">
          {options.map((t) => (
            <button key={t} type="button" className={`smart-chip${isSpecialTag(t) ? ' is-special' : ''}`} aria-pressed={filters.tags.includes(t)} onClick={() => toggleTag(t)} data-testid={`smart-tag-${t}`}>#{t}</button>
          ))}
        </div>
        <div className="smart-chips" role="group" aria-label="How it felt last time">
          {SMART_FEELS.map((f) => (
            <button key={f} type="button" className="smart-chip" aria-pressed={filters.feel.includes(f)} onClick={() => toggleFeel(f)} data-testid={`smart-feel-${f}`}>{FEEL_LABEL[f]}</button>
          ))}
        </div>
      </section>

      {list.length === 0 ? (
        <div className="stack smart-empty" data-testid="smart-none">
          {pool.length === 0
            ? <p>{source === 'discover' ? 'No new drills to find yet.' : 'Save a drill first, or find one on Discover.'}</p>
            : <p>No drills fit these filters. Try fewer.</p>}
          {pool.length === 0 && source === 'library' && <Link to="/library/add?for=train" className="btn btn-block">Add a drill</Link>}
        </div>
      ) : (
        <>
          <p className="muted smart-fit" data-testid="smart-fit">{list.length === 1 ? '1 drill fits' : `${list.length} drills fit`}, best first. {picked.length} ticked.</p>
          <ol className="smart-picks" data-testid="smart-picks">
            {list.map((d) => {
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
          <div className="smart-go">
            <button type="button" className={`btn btn-primary btn-block${tutorial && filled ? ' tutorial-glow' : ''}`} disabled={pickedDrills.length === 0 || start.isPending} onClick={() => void go()} data-testid="smart-start">
              {pickedDrills.length === 0 ? 'Tick a drill to start' : `OK, practice ${pickedDrills.length === 1 ? 'this drill' : `these ${pickedDrills.length}`}`}
            </button>
          </div>
        </>
      )}
      {tutorial && (filled
        ? <TutorialTips step="filled" tips={['The filters filled in from what you wrote. You can change them any time.', 'The best drills for you are ticked: due ones and hard ones first.', 'Tap OK to practice.']} />
        : <TutorialTips step="ask" tips={['Say what you want to practice, in your own words.', 'We wrote one for you. Tap Fill in the filters.']} />)}
    </Screen>
  )
}
