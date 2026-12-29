import type { CircuitDoc, ItemDoc, WithId } from '@8bit/shared'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useDiscoverCollections, useDiscoverDrills, useItemsById, useLibrary, useTopDrills, useUser } from '../../data/hooks.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { itemHref } from '../content/format.ts'
import { plural } from '../ranks/progress.ts'
import { TopDrillMark } from './TopDrillMark.tsx'
import './discover.css'

type Tab = 'drills' | 'collections'

const matches = (q: string, title: string, tags: readonly string[] = []) => {
  const s = q.trim().toLowerCase().replace(/^#/, '')
  return !s || title.toLowerCase().includes(s) || tags.some((t) => t.toLowerCase().includes(s))
}

/**
 * Discover: other dancers' public drills and collections, newest first, to
 * open and save (copy) into your library. Top drills, the 20 most copied,
 * come first and carry the mark.
 */
export function Discover() {
  const [tab, setTab] = useState<Tab>('drills')
  const [q, setQ] = useState('')
  const drills = useDiscoverDrills()
  const collections = useDiscoverCollections()
  const top = useTopDrills()
  const library = useLibrary()
  const saved = useMemo(() => new Set((library.data ?? []).map((e) => e.id)), [library.data])
  const topIds = (top.data ?? []).map((t) => t.id)
  const topItems = useItemsById(topIds)
  const copies = new Map((top.data ?? []).map((t) => [t.id, t.copies]))

  const topList = topItems.map((r) => r.data).filter((it): it is WithId<ItemDoc> => !!it && matches(q, it.title, it.tags))
  const newList = (drills.data ?? []).filter((it) => !copies.has(it.id) && matches(q, it.title, it.tags))
  const colList = (collections.data ?? []).filter((c) => matches(q, c.name))
  const loading = tab === 'drills' ? drills.isPending : collections.isPending
  const error = tab === 'drills' ? drills.error : collections.error

  return (
    <Screen name="discover" title="Discover">
      <p className="muted discover-lede">Drills and collections other dancers made public. Save any to your library.</p>
      <label className="sr-only" htmlFor="discover-q">Search by name or tag</label>
      <input id="discover-q" className="input" type="search" placeholder="Search by name or #tag" value={q} onChange={(e) => setQ(e.target.value)} data-testid="discover-search" />
      <div className="chip-row" role="group" aria-label="Show">
        <button type="button" className="chip" aria-pressed={tab === 'drills'} onClick={() => setTab('drills')}>Drills</button>
        <button type="button" className="chip" aria-pressed={tab === 'collections'} onClick={() => setTab('collections')}>Collections</button>
      </div>
      <Status loading={loading} error={error} />
      {tab === 'drills' && (
        <>
          {topList.length > 0 && (
            <section aria-labelledby="discover-top" className="stack" style={{ gap: 8 }}>
              <h2 id="discover-top" className="discover-head">Top drills</h2>
              <ul className="stack" style={{ gap: 8 }} data-testid="discover-top">
                {topList.map((it) => <DrillRow key={it.id} item={it} saved={saved.has(it.id)} copies={copies.get(it.id)} />)}
              </ul>
            </section>
          )}
          <section aria-labelledby="discover-new" className="stack" style={{ gap: 8 }}>
            <h2 id="discover-new" className="discover-head">New</h2>
            <ul className="stack" style={{ gap: 8 }} data-testid="discover-drills">
              {newList.map((it) => <DrillRow key={it.id} item={it} saved={saved.has(it.id)} />)}
            </ul>
            {drills.data && newList.length === 0 && <p className="muted" data-testid="discover-empty">{q ? 'Nothing matches. Try another word or tag.' : 'No new drills yet.'}</p>}
          </section>
        </>
      )}
      {tab === 'collections' && (
        <>
          <ul className="stack" style={{ gap: 8 }} data-testid="discover-collections">
            {colList.map((c) => <CollectionRow key={c.id} circuit={c} saved={saved.has(c.id)} />)}
          </ul>
          {collections.data && colList.length === 0 && <p className="muted" data-testid="discover-empty">{q ? 'Nothing matches. Try another word.' : 'No collections yet.'}</p>}
        </>
      )}
    </Screen>
  )
}

/** Who made it: a friend's profile name, else the name saved on the public drill or collection. */
function useOwnerName(owner: { kind: string; id: string }, saved?: string) {
  const u = useUser(owner.kind === 'user' ? owner.id : '')
  return u.data?.displayName ?? saved
}

function DrillRow({ item, saved, copies }: { item: WithId<ItemDoc>; saved: boolean; copies?: number }) {
  const owner = useOwnerName(item.owner, item.ownerName)
  const meta = ['Drill', owner, ...item.tags.slice(0, 2).map((t) => `#${t}`)].filter(Boolean).join(' · ')
  return (
    <li className="lib-row lib-row-item" data-testid={`discover-${item.id}`}>
      <Link to={itemHref(item.id)} className="lib-main">
        <Icon name="drill" size={24} />
        <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
          <b className="lib-title">{item.title}</b>
          <span className="muted lib-meta">{meta}</span>
          {(copies !== undefined || saved) && (
            <span className="row badge-row">
              {copies !== undefined && <TopDrillMark copies={copies} />}
              {saved && <span className="discover-saved">In your library</span>}
            </span>
          )}
        </span>
      </Link>
    </li>
  )
}

function CollectionRow({ circuit, saved }: { circuit: WithId<CircuitDoc>; saved: boolean }) {
  const owner = useOwnerName(circuit.owner, circuit.ownerName)
  const meta = [plural(circuit.steps.length, 'drill'), owner].filter(Boolean).join(' · ')
  return (
    <li className="lib-row lib-row-circuit" data-testid={`discover-${circuit.id}`}>
      <Link to={`/circuits/${encodeURIComponent(circuit.id)}`} className="lib-main">
        <Icon name="book" size={24} />
        <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
          <b className="lib-title">{circuit.name}</b>
          <span className="muted lib-meta">{meta}</span>
          {saved && <span className="row badge-row"><span className="discover-saved">In your library</span></span>}
        </span>
      </Link>
    </li>
  )
}
