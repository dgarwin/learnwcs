import { useMemo } from 'react'
import { useAssessments, useItemsById, useLibrary, useMySessions } from '../../data/hooks.ts'
import { tagsOf } from '../library/filter.ts'
import { FEELS, FEEL_LABEL, OTHER, feelLine, trainedByTag } from './trained.ts'

const plural = (n: number) => `${n} ${n === 1 ? 'drill' : 'drills'}`

/**
 * The last four weeks by special tag: one bar per tag, as long as the drills
 * done with it, split by how they felt (easy, just right, hard, not rated).
 * The numbers are written under each bar, so color is never the only way to
 * read it.
 */
export function TrainedChart({ today }: { today: string }) {
  const sessions = useMySessions()
  const library = useLibrary()
  const ratings = useAssessments()
  // Tags from your library (yours and the owner's); drills you did but didn't keep, from the drill itself.
  const libTags = useMemo(() => {
    const tags = new Map<string, string[]>()
    for (const e of library.data ?? []) if (e.item) tags.set(e.item.id, tagsOf(e))
    return tags
  }, [library.data])
  const missing = library.data ? [...new Set((sessions.data ?? []).flatMap((s) => s.items))].filter((id) => !libTags.has(id)) : []
  const others = useItemsById(missing)
  const otherTags = others.map((r) => (r.data ? `${r.data.id}:${r.data.tags.join(',')}` : '')).join('|')
  const rows = useMemo(() => {
    const tags = new Map(libTags)
    for (const part of otherTags.split('|')) {
      const [id, t] = part.split(':')
      if (id) tags.set(id, t ? t.split(',') : [])
    }
    return trainedByTag(sessions.data ?? [], (id) => tags.get(id), ratings.data ?? {}, today)
  }, [sessions.data, libTags, otherTags, ratings.data, today])
  const max = Math.max(1, ...rows.map((r) => r.total))
  const any = rows.some((r) => r.total > 0)

  return (
    <section className="card stack rk-trained" aria-labelledby="rk-trained-h" data-testid="trained">
      <h3 id="rk-trained-h" className="rk-h">What you trained</h3>
      <p className="muted rk-trained-sub">Last 4 weeks, and how it felt</p>
      {any && <div className="rk-legend" aria-hidden="true">
        {FEELS.map((f) => <span key={f}><i className={`rk-feel-${f}`} />{FEEL_LABEL[f]}</span>)}
      </div>}
      {sessions.data && !any && <p className="muted" data-testid="trained-empty">No drills in the last 4 weeks yet. Every one you do shows up here.</p>}
      {any && <ul className="stack rk-trained-rows" style={{ gap: 12 }}>
        {rows.map((r) => {
          const label = r.tag === OTHER ? 'Other' : `#${r.tag}`
          return (
            <li key={r.tag} data-testid={`trained-${r.tag}`} aria-label={`${label}: ${plural(r.total)}${r.total ? `, ${feelLine(r)}` : ''}`}>
              <div className="row rk-trained-head" aria-hidden="true">
                <b className="grow">{label}</b>
                <span className="muted">{plural(r.total)}</span>
              </div>
              <div className="rk-bar" aria-hidden="true">
                {r.total === 0 && <span className="rk-bar-zero" />}
                {FEELS.filter((f) => r[f] > 0).map((f) => (
                  <span key={f} className={`rk-seg rk-feel-${f}`} style={{ width: `${(r[f] / max) * 100}%` }} title={`${label}: ${r[f]} ${FEEL_LABEL[f]}`} data-feel={f} data-n={r[f]} />
                ))}
              </div>
              {r.total > 0 && <small className="muted rk-trained-line" aria-hidden="true">{feelLine(r)}</small>}
            </li>
          )
        })}
      </ul>}
    </section>
  )
}
