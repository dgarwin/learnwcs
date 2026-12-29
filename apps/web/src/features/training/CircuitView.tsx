import { DeleteCollection } from './CircuitNew.tsx'
import { Link, useParams } from 'react-router'
import { useCircuit, useItem, useItemsById, useLibrary, useMe, useSaveToLibrary, useSetDiscover, useSetPublic, useUser } from '../../data/hooks.ts'
import type { CircuitDoc, WithId } from '@8bit/shared'
import { Screen, Status } from '../../ui/Screen.tsx'
import { Icon } from '../../pixel/icons.tsx'
import { ShareAction } from '../../ui/ShareAction.tsx'
import { DiscoverSwitch, PublicSwitch } from '../content/PublicSwitch.tsx'
import { isPublicCircuit } from '../content/publicity.ts'
import { plural } from '../ranks/progress.ts'
import './training.css'

/**
 * /circuits/:id. A circuit is a collection of drills played in order, so its
 * page is that list: each drill with how long it runs and how to do it, the
 * total, and Start. Edit (yours, or your copy of someone else's) changes the
 * drills, their order and their lengths. One that isn't in your library yet
 * (a friend's, from their studio) can be added, and brings its drills along.
 */
export function CircuitView() {
  const { circuitId = '' } = useParams()
  const circuit = useCircuit(circuitId)
  const library = useLibrary()
  const me = useMe()
  const save = useSaveToLibrary()
  const c = circuit.data
  const owner = useUser(c?.owner.kind === 'user' ? c.owner.id : '')
  // Its drills, loaded with the page, so the share page has them at hand.
  useItemsById(c?.steps.map((s) => s.itemId) ?? [])

  if (!c) {
    return (
      <Screen name="circuit" title="Collection" back="/library">
        <Status loading={circuit.isPending} error={circuit.error} />
        {c === null && <p className="muted">This collection isn’t here any more.</p>}
      </Screen>
    )
  }
  const inLibrary = !!library.data?.some((l) => l.kind === 'circuit' && l.id === c.id)
  const mine = c.owner.kind === 'user' && c.owner.id === me.data?.id
  const by = mine ? 'Yours' : owner.data?.displayName ?? c?.ownerName

  return (
    <Screen
      name="circuit"
      title={<span className="content-head"><Icon name="book" size={24} />{c.name}</span>}
      back="/library"
      action={me.data ? <ShareAction testid="circuit-share" to={`/share/collection/${encodeURIComponent(c.id)}`} label="Share this collection" /> : undefined}
    >
      <p className="muted circuit-sum" data-testid="circuit-summary">
        {plural(c.steps.length, 'drill')}{by ? ` · ${by}` : ''}
      </p>
      <ol className="stack circuit-drills" data-testid="circuit-drills" aria-label="Drills, in order">
        {c.steps.map((s, i) => <DrillLine key={`${i}-${s.itemId}`} n={i + 1} itemId={s.itemId} />)}
      </ol>
      {mine && <MakePublic circuit={c} />}
      {mine && <DiscoverChoice circuit={c} />}
      {mine && <DeleteCollection id={c.id} name={c.name} />}
      <div className="grow" />
      <div className="practice-bar row" style={{ gap: 8 }}>
        {inLibrary || mine ? (
          <Link to={`/circuits/new?edit=${encodeURIComponent(c.id)}`} className="btn" data-testid="circuit-edit">Edit</Link>
        ) : (
          <button type="button" className="btn" disabled={save.isPending} onClick={() => save.mutate({ kind: 'circuit', id: c.id })} data-testid="circuit-save">
            {save.isPending ? 'Adding…' : 'Add to library'}
          </button>
        )}
        <Link to={`/train/play?circuit=${encodeURIComponent(c.id)}`} className="btn btn-primary grow" data-testid="circuit-start">
          Start · {plural(c.steps.length, 'drill')}
        </Link>
      </div>
    </Screen>
  )
}

/** One drill of the circuit: its place and name, and how to do it underneath. */
function DrillLine({ n, itemId }: { n: number; itemId: string }) {
  const item = useItem(itemId)
  const it = item.data
  const title = it?.title ?? (item.isPending ? 'Loading…' : 'A drill no longer shared')
  return (
    <li className="lib-row lib-row-item circuit-drill" data-testid={`circuit-drill-${n}`}>
      <details>
        <summary className="row circuit-drill-head">
          <span className="step-n" aria-hidden="true">{n}</span>
          <b className="grow lib-title">{title}</b>
        </summary>
        <p className="content-text circuit-drill-text">{it?.text || 'No steps written for this one yet.'}</p>
      </details>
    </li>
  )
}

/** Your own collection: public (anyone, with its drills, and on your studio's shelf) or only yours. */
function MakePublic({ circuit }: { circuit: WithId<CircuitDoc> }) {
  const set = useSetPublic()
  const on = set.isPending ? !!set.variables?.pub : isPublicCircuit(circuit)
  return (
    <PublicSwitch
      on={on}
      disabled={set.isPending}
      error={set.isError ? 'That didn’t save. Please try again.' : null}
      onChange={(pub) => set.mutate({ kind: 'circuit', circuit, pub })}
    />
  )
}

/** Public, and in Discover only if you turn it on. */
function DiscoverChoice({ circuit }: { circuit: WithId<CircuitDoc> }) {
  const set = useSetDiscover()
  if (!isPublicCircuit(circuit)) return null
  const on = set.isPending ? !!set.variables?.on : circuit.discover === true
  return (
    <DiscoverSwitch
      on={on}
      disabled={set.isPending}
      error={set.isError ? 'That didn’t save. Please try again.' : null}
      onChange={(v) => set.mutate({ kind: 'circuit', circuit, on: v })}
    />
  )
}
