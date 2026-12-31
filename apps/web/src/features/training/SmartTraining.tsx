import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { SMART_ASK_MAX, type SmartHow, type SmartSource } from '@8bit/shared'
import { useDiscoverDrills, useLibrary, useSmartPick, useSmartSkips } from '../../data/hooks.ts'
import { track } from '../../analytics/activity.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { practiceOnly } from '../library/filter.ts'
import { useRecents } from '../library/useRecents.ts'
import { encodeMix, stepSeconds } from './plan.ts'
import { candidates, decideForMe, discoverDrills, libraryDrills, type SmartDrill } from './smartPick.ts'
import './smart.css'

interface Picked {
  drills: SmartDrill[]
  how: SmartHow
  why?: string
  pickId?: string
  ask?: string
}

/**
 * Smart training: from your library or new drills (Discover), then say what
 * you want to train and we pick (the API's model, smart/prompt.ts), or Decide
 * for me: two from your library by spaced practice and one new one. Each pick
 * is kept, and a skip in the session that follows makes that drill less likely
 * next time (?smart=<pickId> on the player).
 */
export function SmartTraining() {
  const library = useLibrary()
  const discover = useDiscoverDrills()
  const skips = useSmartSkips()
  const rated = useRecents()
  const pick = useSmartPick()
  const [source, setSource] = useState<SmartSource | null>(null)
  const [ask, setAsk] = useState('')
  const [picked, setPicked] = useState<Picked | null>(null)

  const mine = practiceOnly(library.data ?? [])
  const saved = new Set(mine.map((e) => e.id))
  const fresh = discoverDrills(discover.data ?? [], saved)
  const loaded = !!library.data && !!discover.data && !!skips.data

  const decide = async () => {
    const drills = decideForMe(mine, rated, fresh, skips.data ?? {})
    const given = drills.map((d) => ({ id: d.id, title: d.item.title, from: d.from }))
    // The record is for tuning later: the drills don't wait on it.
    const res = await pick.mutateAsync({ mode: 'decide', source: source ?? 'library', given }).catch(() => null)
    setPicked({ drills, how: 'decide', pickId: res?.pickId })
  }
  const find = async (e: FormEvent) => {
    e.preventDefault()
    const text = ask.trim()
    if (!text) return void decide()
    const pool = source === 'discover' ? fresh : libraryDrills(mine)
    if (pool.length === 0) return setPicked({ drills: [], how: 'words', ask: text })
    const res = await pick.mutateAsync({ mode: 'ask', source: source ?? 'library', ask: text, candidates: candidates(pool, rated, skips.data ?? {}) }).catch(() => null)
    if (!res) return
    const byId = new Map(pool.map((d) => [d.id, d]))
    setPicked({ drills: res.ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])), how: res.how, why: res.why, pickId: res.pickId, ask: text })
  }

  if (!loaded) {
    return (
      <Screen name="train-smart" title="Smart training" back="/train">
        <Status loading={!library.error && !discover.error && !skips.error} error={library.error ?? discover.error ?? skips.error} />
      </Screen>
    )
  }

  if (picked) {
    const mix = encodeMix(picked.drills.map((d) => ({ kind: 'item', id: d.id, seconds: stepSeconds(d.item) })))
    const play = `/train/play?mix=${encodeURIComponent(mix)}${picked.pickId ? `&smart=${encodeURIComponent(picked.pickId)}` : ''}`
    const where = source === 'discover' ? 'the new drills' : 'your library'
    return (
      <Screen name="train-smart" title="Smart training" back="/train">
        {picked.drills.length === 0 ? (
          <div className="stack smart-empty" data-testid="smart-none">
            {picked.ask
              ? <p>Nothing in {where} fits that. Try other words, or let us decide.</p>
              : <p>Save a drill first, or find one on Discover.</p>}
            {!picked.ask && <Link to="/library/add?for=train" className="btn btn-block">Add a drill</Link>}
          </div>
        ) : (
          <>
            <p className="smart-why" data-testid="smart-why">{picked.why ?? (picked.how === 'decide' ? 'Two from your library that are due, and one new one.' : 'These fit what you asked for.')}</p>
            <ol className="smart-picks" data-testid="smart-picks">
              {picked.drills.map((d) => (
                <li key={d.id} className="smart-pick" data-testid={`smart-pick-${d.id}`}>
                  <Icon name="drill" size={20} />
                  <span className="smart-pick-name">
                    <b>{d.item.title}</b>
                    {d.tags.length > 0 && <small className="muted">{d.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}</small>}
                  </span>
                  {d.from === 'discover' && <span className="smart-new">New</span>}
                </li>
              ))}
            </ol>
            <Link
              to={play}
              className="btn btn-primary btn-block"
              data-testid="smart-start"
              onClick={() => track('practice_start', { drills: picked.drills.length, circuits: 0 })}
            >
              Start
            </Link>
          </>
        )}
        <button type="button" className="btn btn-block smart-again" onClick={() => setPicked(null)} data-testid="smart-again">Pick again</button>
      </Screen>
    )
  }

  if (!source) {
    return (
      <Screen name="train-smart" title="Smart training" back="/train">
        <p className="smart-q"><b>Which drills?</b></p>
        <div className="train-ways">
          <button type="button" className="train-way" onClick={() => setSource('library')} data-testid="smart-library">
            <h2><Icon name="book" size={28} />My library</h2>
            <p>Drills you’ve saved.</p>
          </button>
          <button type="button" className="train-way" onClick={() => setSource('discover')} data-testid="smart-discover">
            <h2><Icon name="star" size={28} />New drills</h2>
            <p>Drills other dancers shared.</p>
          </button>
        </div>
      </Screen>
    )
  }

  const typed = ask.trim().length > 0
  return (
    <Screen name="train-smart" title="Smart training" back="/train">
      <form className="stack" style={{ gap: 12 }} onSubmit={(e) => void find(e)}>
        <label className="stack" style={{ gap: 4 }}>
          <b className="smart-q">What do you want to train?</b>
          <textarea
            className="input smart-ask"
            rows={3}
            value={ask}
            maxLength={SMART_ASK_MAX}
            placeholder="e.g. my anchor, or smoother whips"
            onChange={(e) => setAsk(e.target.value)}
            data-testid="smart-ask"
          />
          <span className="muted" style={{ fontSize: 13 }}>
            From {source === 'discover' ? 'new drills' : 'your library'}. <button type="button" className="link-button" onClick={() => setSource(null)} data-testid="smart-change">Change</button>
          </span>
        </label>
        {pick.isError && <p role="alert" className="muted">Couldn’t pick just now. Try again.</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={pick.isPending} data-testid={typed ? 'smart-find' : 'smart-decide'}>
          {pick.isPending ? 'Picking…' : typed ? 'Find drills' : 'Decide for me'}
        </button>
      </form>
    </Screen>
  )
}
