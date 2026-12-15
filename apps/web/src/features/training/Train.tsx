import type { CircuitDoc, WithId } from '@8bit/shared'
import { Link, useSearchParams } from 'react-router'
import { useCircuits, useDueDrills, useFriends, useLibrary, useMe } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { BUDGETS, parseBudget, roughMinutes, smartPlan } from './plan.ts'
import './training.css'

/**
 * S15. Train: how long have you got, then smart drills, a circuit, or logging
 * what you already did. Everything here is a suggestion: nothing is due, owed
 * or missed.
 */
export function Train() {
  const [params, setParams] = useSearchParams()
  const budget = parseBudget(params.get('min'))
  const me = useMe()
  const due = useDueDrills(budget * 60)
  const library = useLibrary()
  const mine = useCircuits({ kind: 'user', id: me.data?.id ?? '' })
  const friends = useFriends()

  const plan = due.data ? smartPlan(due.data, budget) : null
  const drills = plan?.steps ?? []
  const owners = new Map<string, string>((friends.data ?? []).map((f) => [f.id, f.displayName]))

  // My own circuits first, then the ones I saved from others; each once.
  const circuits: WithId<CircuitDoc>[] = []
  const seen = new Set<string>()
  for (const c of [...(mine.data ?? []), ...(library.data ?? []).flatMap((l) => (l.circuit ? [l.circuit] : []))]) {
    if (!seen.has(c.id)) {
      seen.add(c.id)
      circuits.push(c)
    }
  }
  const from = (c: WithId<CircuitDoc>) =>
    c.owner.kind === 'user' && c.owner.id === me.data?.id ? 'Yours' : `From ${owners.get(c.owner.id) ?? (c.owner.kind === 'event' ? 'an event' : 'a friend')}`

  const pick = (m: number) => setParams((p) => {
    p.set('min', String(m))
    return p
  }, { replace: true })
  const smartHref = `/train/play?mode=smart&min=${budget}`

  return (
    <Screen name="train" title="Train">
      <p className="muted train-sub">No pressure. Even a minute counts.</p>

      <div className="stack" style={{ gap: 8 }}>
        <span id="budget-label" className="label" style={{ color: 'var(--chalk)' }}>How long have you got?</span>
        <div className="budget-grid" role="group" aria-labelledby="budget-label">
          {BUDGETS.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={budget === m} onClick={() => pick(m)}>
              {m} min
            </button>
          ))}
        </div>
      </div>

      <Link to={smartHref} className="smart-card" data-testid="smart-card" aria-describedby="smart-what">
        <span className="row" style={{ justifyContent: 'space-between' }}>
          <b className="smart-title">Smart drills</b>
          <span className="tag-gold">SUGGESTED</span>
        </span>
        <span id="smart-what" className="smart-what">
          {due.isPending
            ? 'Picking drills…'
            : drills.length > 0
              ? `${drills.length} ${drills.length === 1 ? 'drill' : 'drills'} for ${budget} min. We picked them from how they felt last time.`
              : 'Save a drill from any studio and it shows up here.'}
        </span>
        {drills.length > 0 && (
          <span className="muted smart-list" data-testid="due-drills">{drills.map((d) => d.item!.title).join(' · ')}</span>
        )}
      </Link>
      <Status error={due.error} />

      <h2 className="section-label">OR PICK A CIRCUIT</h2>
      <Status loading={library.isPending} error={library.error ?? mine.error} />
      <ul className="stack" style={{ gap: 8 }} data-testid="train-circuits">
        {circuits.map((c) => (
          <li key={c.id}>
            <Link to={`/train/play?circuit=${encodeURIComponent(c.id)}`} className="pick-row">
              <span className="stack grow" style={{ gap: 0 }}>
                <b>{c.name}</b>
                <span className="muted pick-meta">{from(c)} · {c.steps.length} {c.steps.length === 1 ? 'step' : 'steps'}</span>
              </span>
              <span className="pick-len">{roughMinutes(c.totalSec)}</span>
            </Link>
          </li>
        ))}
        {library.data && mine.data && circuits.length === 0 && (
          <li className="muted">No circuits yet. <Link to="/circuits/new" className="inline-link">Build one</Link> from your library.</li>
        )}
      </ul>

      <div className="row train-links">
        <Link to="/library">Pick from my library</Link>
        <Link to={`/train/play?mode=log&min=${budget}`}>Log practice I already did</Link>
      </div>

      <div className="grow" />
      <Link to={smartHref} className="btn btn-primary btn-block start-smart" data-testid="start-smart">
        Start {budget} {budget === 1 ? 'minute' : 'minutes'} of smart drills
      </Link>
    </Screen>
  )
}
