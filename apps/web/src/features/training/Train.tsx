import type { CircuitDoc, WithId } from '@8bit/shared'
import { Link, useSearchParams } from 'react-router'
import { useCircuits, useDueDrills, useFriends, useLeaderboard, useLibrary, useMe } from '../../data/hooks.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useBlocked } from '../block/hooks.ts'
import { plural, scopeOf, splitBoard } from '../ranks/progress.ts'
import { Podium } from '../ranks/parts.tsx'
import { BUDGETS, parseBudget, roughMinutes, smartPlan } from './plan.ts'
import '../ranks/ranks.css'
import './training.css'

/**
 * S15. Train: how long have you got, then smart drills, a circuit, or logging
 * what you already did, with Start at the top right. Everything here is a
 * suggestion: nothing is due, owed or missed. The friends board is one line
 * here; the full boards (Ranks) open from it.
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
  const start = (
    <Link to={smartHref} className="btn btn-primary share-action" aria-label={`Start ${plural(budget, 'minute')} of smart drills`} data-testid="start-smart">
      <Icon name="play" size={16} />
      Start
    </Link>
  )

  return (
    <Screen name="train" title="Train" action={start}>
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
        <span id="smart-what" className="muted smart-list" data-testid={drills.length > 0 ? 'due-drills' : undefined}>
          {due.isPending
            ? 'Picking drills…'
            : drills.length > 0
              ? drills.map((d) => d.item!.title).join(' · ')
              : 'Save a drill from any studio and it shows up here.'}
        </span>
      </Link>
      <Status error={due.error} />

      <Status loading={library.isPending} error={library.error ?? mine.error} />
      <ul className="stack" style={{ gap: 8 }} data-testid="train-circuits" aria-label="Or pick a circuit">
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
        <Link to="/library">My library</Link>
        <Link to={`/train/play?mode=log&min=${budget}`}>Log past practice</Link>
      </div>

      <BoardCard meId={me.data?.id} scene={me.data?.homeScene} />
    </Screen>
  )
}

/** Where you stand among friends, in one line; the full boards open from it. */
function BoardCard({ meId, scene }: { meId?: string; scene?: string }) {
  const board = useLeaderboard(scopeOf('friends', scene))
  const blocked = useBlocked()
  const split = board.data ? splitBoard(blocked.visible(board.data.rows, (r) => r.uid)) : null
  const mine = split?.ranked.find((r) => r.uid === meId)
  const text = split ? 'A minute of practice puts you on the board' : 'Training days with friends'
  return (
    <Link to="/ranks" className="train-board" data-testid="train-board">
      <span className="row train-board-head">
        <Icon name="ranks" size={20} />
        <b className="grow">Ranks</b>
        <span aria-hidden="true" className="pick-len">See all ›</span>
      </span>
      {/* The podium says where you stand; the line is for when you're not on it yet. */}
      {!mine && <span className="muted pick-meta">{text}</span>}
      {split && split.ranked.length > 0 && <Podium rows={split.ranked} meId={meId} size={28} scale={0.6} />}
    </Link>
  )
}
