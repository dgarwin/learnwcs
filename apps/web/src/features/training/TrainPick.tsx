import type { CircuitDoc, WithId } from '@8bit/shared'
import { Link, useSearchParams } from 'react-router'
import { useCircuits, useDueDrills, useFriends, useLibrary, useMe } from '../../data/hooks.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { plural } from '../ranks/progress.ts'
import { BUDGETS, parseBudget, roughMinutes, smartPlan } from './plan.ts'
import './training.css'

/** Smart circuit: how long have you got, then tap the drills it picked to start. */
export function TrainSmart() {
  const [params, setParams] = useSearchParams()
  const budget = parseBudget(params.get('min'))
  const due = useDueDrills(budget * 60)
  const drills = (due.data ? smartPlan(due.data, budget) : null)?.steps ?? []
  const pick = (m: number) => setParams((p) => {
    p.set('min', String(m))
    return p
  }, { replace: true })
  const smartHref = `/train/play?mode=smart&min=${budget}`

  return (
    <Screen name="train-smart" title="Smart circuit" back="/train">
      <p className="muted train-sub">Drills picked from how they felt last time. Even a minute counts.</p>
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
      <Link to={smartHref} className="smart-card" data-testid="start-smart" aria-describedby="smart-what">
        <span className="row" style={{ justifyContent: 'space-between' }}>
          <b className="smart-title">{drills.length > 0 ? `${plural(drills.length, 'drill')} for ${budget} min` : 'Smart drills'}</b>
          <span className="tag-gold"><Icon name="play" size={12} /> START</span>
        </span>
        <span id="smart-what" className="muted smart-list" data-testid={drills.length > 0 ? 'due-drills' : undefined}>
          {due.isPending
            ? 'Picking drills…'
            : drills.length > 0
              ? drills.map((d) => d.item!.title).join(' · ')
              : 'Save a drill from any studio and it shows up here.'}
        </span>
      </Link>
      <Status error={due.error} />
    </Screen>
  )
}

/** Circuit: your circuits, then the ones you saved from others. */
export function TrainCircuits() {
  const me = useMe()
  const library = useLibrary()
  const mine = useCircuits({ kind: 'user', id: me.data?.id ?? '' })
  const friends = useFriends()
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

  return (
    <Screen name="train-circuits" title="Pick a circuit" back="/train">
      <Status loading={library.isPending} error={library.error ?? mine.error} />
      <ul className="stack" style={{ gap: 8 }} data-testid="train-circuits" aria-label="Circuits">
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
    </Screen>
  )
}
