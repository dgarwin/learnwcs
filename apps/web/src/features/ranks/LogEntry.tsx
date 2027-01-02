// One session in the practice log. A drill done on its own shows how it felt;
// a collection shows no difficulty of its own, just its drills underneath,
// each with how it felt.
import { useMemo } from 'react'
import { Link } from 'react-router'
import { isQuickDrill, SPECIAL_TAGS, type SessionDoc, type WithId } from '@8bit/shared'
import { useAssessments, useCircuitsById, useItemsById, useLibrary } from '../../data/hooks.ts'
import { feelAt, RATING_LABEL } from '../library/assess.ts'
import { logParts, type LogCircuit } from './logParts.ts'

const KIND: Record<SessionDoc['kind'], string> = {
  smart: 'Smart drills',
  circuit: 'Collection',
  item: 'Drill',
  log: 'Logged practice',
}

const drillCount = (n: number) => (n ? `${n} ${n === 1 ? 'drill' : 'drills'}` : '')

export function LogEntry({ s, when, testid }: { s: WithId<SessionDoc>; when?: string; testid?: string }) {
  const library = useLibrary()
  const assessments = useAssessments()
  const rated = assessments.data ?? {}
  const mine = useMemo(() => {
    const circuits = new Map<string, LogCircuit>()
    const titles = new Map<string, string>()
    const tags = new Map<string, readonly string[]>()
    for (const e of library.data ?? []) {
      if (e.circuit) circuits.set(e.circuit.id, e.circuit)
      if (e.item) {
        titles.set(e.item.id, e.item.title)
        tags.set(e.item.id, e.item.tags)
      }
    }
    return { circuits, titles, tags }
  }, [library.data])
  // Collections and drills you no longer have saved are looked up on their own.
  const missingCircuits = (s.circuits ?? []).filter((id) => !mine.circuits.has(id))
  const fetchedCircuits = useCircuitsById(missingCircuits)
  const known = new Map(mine.circuits)
  fetchedCircuits.data?.forEach((c, i) => c && known.set(missingCircuits[i], { ...c, id: missingCircuits[i] }))
  const groups = logParts(s, known)
  const drillIds = [...new Set(s.items)]
  const missingDrills = drillIds.filter((id) => !mine.titles.has(id))
  const fetchedDrills = useItemsById(missingDrills)
  const knownName = (id: string) => mine.titles.get(id) ?? fetchedDrills[missingDrills.indexOf(id)]?.data?.title
  // The Discover tags of what was practised: Quick practice's chosen ones, else its drills'.
  const keyTags = s.tags?.length
    ? SPECIAL_TAGS.filter((t) => s.tags!.includes(t))
    : SPECIAL_TAGS.filter((t) => drillIds.some((id) => !isQuickDrill(id) && (mine.tags.get(id) ?? fetchedDrills[missingDrills.indexOf(id)]?.data?.tags ?? []).includes(t)))
  const nameOf = (id: string) => knownName(id) ?? 'A drill'
  // A drill that's still there opens its page: how it felt each time, and what you wrote.
  const drillLink = (id: string, t?: string) => knownName(id)
    ? <Link to={`/c/${encodeURIComponent(id)}`} className="log-drill-link" data-testid={t}>{nameOf(id)}</Link>
    : nameOf(id)

  const circuitGroups = groups.filter((g) => g.circuit)
  const named = circuitGroups.map((g) => g.circuit!.name ?? 'Collection')
  // Quick practice keeps its goal in the note: the title stays Quick practice, the goal goes under it.
  const quick = s.kind === 'item' && drillIds.length === 1 && isQuickDrill(drillIds[0])
  const title = s.note && !quick
    ? s.note
    : named.length
      ? named.length === 1 ? named[0] : `${named[0]} +${named.length - 1}`
      : drillIds.length === 1 ? nameOf(drillIds[0]) : drillIds.length ? `${nameOf(drillIds[0])} +${drillIds.length - 1}` : KIND[s.kind]
  // One drill on its own: its difficulty is the session's. Otherwise each drill says its own, underneath.
  const alone = !circuitGroups.length && drillIds.length === 1
  const feel = (id: string) => feelAt(rated[id], s.startedAt)
  const badge = (id: string, t?: string) => {
    const r = feel(id)
    if (r) return <span className={`feel feel-${r}`} data-testid={t}>{RATING_LABEL[r]}</span>
    // Finished, never rated (the practice counts all the same). Said once the ratings are in.
    return assessments.isSuccess ? <span className="feel feel-none" data-testid={t}>Not rated</span> : null
  }

  return (
    <li className="list-row log-entry" data-testid={testid}>
      <span className="stack grow" style={{ gap: 2, minWidth: 0 }}>
        <span className="row" style={{ gap: 8 }}>
          <span className="rk-log-title grow">{alone && (!s.note || quick) ? drillLink(drillIds[0], testid && `${testid}-link`) : title}</span>
          <span className="muted">{drillCount(drillIds.length)}</span>
        </span>
        {when && <span className="muted">{when}</span>}
        {quick && s.note && <span className="log-goal" data-testid={testid && `${testid}-goal`}><b>Goal:</b> {s.note}</span>}
        {alone && badge(drillIds[0], testid && `${testid}-feel`)}
        {/* Always its Discover tags: for Quick practice, the ones you chose that time. */}
        {keyTags.length > 0 && (
          <ul className="tag-list" aria-label={s.tags?.length ? 'Working on' : 'Discover tags'} data-testid={testid && `${testid}-tags`}>
            {keyTags.map((t) => <li key={t} className="tag">#{t}</li>)}
          </ul>
        )}
        {!alone && drillIds.length > 0 && (
          <span className="stack log-drills" style={{ gap: 4 }}>
            {groups.map((g, gi) => (
              <span key={g.circuit?.id ?? 'loose'} className="stack" style={{ gap: 4 }}>
                {/* Say which collection only when there's more than one thing here. */}
                {groups.length > 1 && (
                  <span className="log-group">{g.circuit ? g.circuit.name ?? 'Collection' : 'On their own'}</span>
                )}
                <ul className="stack" style={{ gap: 4 }} aria-label={g.circuit ? `Drills of ${g.circuit.name ?? 'the collection'}` : 'Drills'} data-testid={testid && `${testid}-drills-${gi}`}>
                  {g.drills.map((id) => (
                    <li key={id} className="row log-drill">
                      <span className="grow">{drillLink(id, testid && `${testid}-link-${id}`)}</span>
                      {badge(id)}
                    </li>
                  ))}
                </ul>
              </span>
            ))}
          </span>
        )}
      </span>
    </li>
  )
}
