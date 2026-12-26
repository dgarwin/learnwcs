import { DeleteCollection } from './CircuitNew.tsx'
import { Link, useParams } from 'react-router'
import { useCircuit, useItem, useLibrary, useMe, useSaveToLibrary, useUser } from '../../data/hooks.ts'
import type { ItemDoc } from '@8bit/shared'
import { useDataClient } from '../../data/context.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { ShareAction } from '../../ui/ShareAction.tsx'
import { collectionShare, shareThing } from '../shared/links.ts'
import { plural } from '../ranks/progress.ts'
import { lengthLabel, roughMinutes } from './plan.ts'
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
  const client = useDataClient()
  const c = circuit.data
  const owner = useUser(c?.owner.kind === 'user' ? c.owner.id : '')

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
  const by = mine ? 'Yours' : owner.data?.displayName

  return (
    <Screen
      name="circuit"
      title={c.name}
      back="/library"
      action={(
        <ShareAction
          testid="circuit-share"
          onShare={async () => {
            // Each drill as it is now: the link keeps a copy, for anyone to open.
            const items = new Map<string, ItemDoc>()
            for (const s of c.steps) {
              const it = await client.item(s.itemId).catch(() => null)
              if (it) items.set(s.itemId, it)
            }
            return shareThing(client, collectionShare(c, items))
          }}
        />
      )}
    >
      <p className="muted circuit-sum" data-testid="circuit-summary">
        {plural(c.steps.length, 'drill')} · {roughMinutes(c.totalSec)}{by ? ` · ${by}` : ''}
      </p>
      <ol className="stack circuit-drills" data-testid="circuit-drills" aria-label="Drills, in order">
        {c.steps.map((s, i) => <DrillLine key={`${i}-${s.itemId}`} n={i + 1} itemId={s.itemId} seconds={s.seconds} />)}
      </ol>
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
          Start · {roughMinutes(c.totalSec)}
        </Link>
      </div>
    </Screen>
  )
}

/** One drill of the circuit: its place, name and length, and how to do it underneath. */
function DrillLine({ n, itemId, seconds }: { n: number; itemId: string; seconds: number }) {
  const item = useItem(itemId)
  const it = item.data
  const title = it?.title ?? (item.isPending ? 'Loading…' : 'A drill no longer shared')
  return (
    <li className="lib-row lib-row-item circuit-drill" data-testid={`circuit-drill-${n}`}>
      <details>
        <summary className="row circuit-drill-head">
          <span className="step-n" aria-hidden="true">{n}</span>
          <b className="grow lib-title">{title}</b>
          <span className="muted step-len">{lengthLabel(seconds)}</span>
        </summary>
        <p className="content-text circuit-drill-text">{it?.text || 'No steps written for this one yet.'}</p>
      </details>
    </li>
  )
}
