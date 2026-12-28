// /library/import: drills from a sheet. Three steps: where from (a Google
// Sheets link, cells pasted from any sheet, or a CSV file), then a summary to
// check (what each collection becomes, and anything we had to change), then
// the import itself. Nothing is made until you confirm.
import type { CircuitDoc, WithId } from '@8bit/shared'
import { useQueryClient } from '@tanstack/react-query'
import { useId, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { useDataClient } from '../../data/context.ts'
import { useCircuits, useMe } from '../../data/hooks.ts'
import { parseVideo } from '../../media/video.ts'
import { Screen } from '../../ui/Screen.tsx'
import { plural } from '../ranks/progress.ts'
import { defaultTarget, fits, runImport, type ImportResult, type Target } from './run.ts'
import { fetchSheet, MAX_STEPS, parseTable, planImport, sheetCsvUrl, type ImportPlan } from './sheet.ts'
import './import.css'

type Stage = { at: 'source' } | { at: 'review'; plan: ImportPlan; targets: Target[] } | { at: 'running'; done: number; total: number } | { at: 'done'; result: ImportResult }

export function ImportDrills() {
  const me = useMe()
  const circuits = useCircuits({ kind: 'user', id: me.data?.id ?? '' })
  const mine = circuits.data ?? []
  const client = useDataClient()
  const qc = useQueryClient()
  const [stage, setStage] = useState<Stage>({ at: 'source' })
  const [error, setError] = useState<string | null>(null)

  const review = (table: string[][]) => {
    const plan = planImport(table)
    if (plan.drills === 0) {
      setError('We didn’t find any drills. Each row needs a drill name, in a column called Drill.')
      return
    }
    setError(null)
    setStage({ at: 'review', plan, targets: plan.groups.map((g) => defaultTarget(g, mine)) })
  }
  const go = async (plan: ImportPlan, targets: Target[]) => {
    setStage({ at: 'running', done: 0, total: plan.drills })
    try {
      const result = await runImport(client, plan.groups, targets, mine, (done, total) => setStage({ at: 'running', done, total }))
      setStage({ at: 'done', result })
    } catch {
      setError('The import stopped partway. What was made is in your library; check it, then import the rest.')
      setStage({ at: 'source' })
    } finally {
      await qc.invalidateQueries()
    }
  }

  return (
    <Screen name="import" title="Import drills" back="/library">
      {stage.at === 'source' && <Source onTable={review} error={error} setError={setError} />}
      {stage.at === 'review' && (
        <Review
          plan={stage.plan} targets={stage.targets} mine={mine}
          onTargets={(targets) => setStage({ ...stage, targets })}
          onBack={() => setStage({ at: 'source' })}
          onGo={() => void go(stage.plan, stage.targets)}
        />
      )}
      {stage.at === 'running' && (
        <div className="card stack imp-running" role="status" data-testid="import-running">
          <b>Importing…</b>
          <progress max={stage.total} value={stage.done} aria-label="Drills imported" />
          <span className="muted">{stage.done} of {plural(stage.total, 'drill')}</span>
        </div>
      )}
      {stage.at === 'done' && <Done result={stage.result} />}
    </Screen>
  )
}

function Source({ onTable, error, setError }: { onTable: (t: string[][]) => void; error: string | null; setError: (e: string | null) => void }) {
  const ids = { link: useId(), paste: useId(), file: useId() }
  const [link, setLink] = useState('')
  const [paste, setPaste] = useState('')
  const [busy, setBusy] = useState(false)
  const open = async () => {
    setError(null)
    if (!sheetCsvUrl(link)) {
      setError('That isn’t a Google Sheets link. It starts with https://docs.google.com/spreadsheets/')
      return
    }
    setBusy(true)
    try {
      onTable(await fetchSheet(link))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We couldn’t open that sheet.')
    } finally {
      setBusy(false)
    }
  }
  const file = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setError(null)
    onTable(parseTable(await f.text()))
  }
  return (
    <>
      <div className="card stack imp-how" data-testid="import-how">
        <b>One row a drill</b>
        <table className="imp-template">
          <thead><tr><th>Collection</th><th>Drill</th><th>How to</th><th>Link</th><th>Tags</th></tr></thead>
          <tbody><tr><td>Week 1</td><td>Wall sit frame</td><td>Push your hips…</td><td>https://…</td><td>frame</td></tr></tbody>
        </table>
        <small className="muted">
          Only Drill is needed; you can add an Objective column too. Rows with the same Collection become one collection; leave it blank for drills on their own.
          A row with just a name is an empty drill to fill in later. You check everything before it’s made.
        </small>
      </div>

      <div className="field">
        <label htmlFor={ids.link} className="label">Google Sheets link</label>
        <div className="row" style={{ gap: 8 }}>
          <input id={ids.link} className="input grow" type="url" inputMode="url" autoComplete="off" placeholder="https://docs.google.com/spreadsheets/d/…" value={link} onChange={(e) => setLink(e.target.value)} data-testid="import-link" />
          <button type="button" className="btn btn-primary" disabled={busy || !link.trim()} onClick={() => void open()} data-testid="import-open">{busy ? 'Opening…' : 'Open'}</button>
        </div>
        <small className="muted">Shared with Anyone with the link. The tab in the link is the one we read.</small>
      </div>

      <div className="field">
        <label htmlFor={ids.paste} className="label">Or paste the cells</label>
        <textarea id={ids.paste} className="input textarea" rows={4} placeholder="Select the cells in your sheet, header row too, copy, and paste here" value={paste} onChange={(e) => setPaste(e.target.value)} data-testid="import-paste" />
        <button type="button" className="btn" disabled={!paste.trim()} onClick={() => { setError(null); onTable(parseTable(paste)) }} data-testid="import-paste-go">Check these</button>
      </div>

      <div className="field">
        <label htmlFor={ids.file} className="label">Or a CSV file</label>
        <input id={ids.file} type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values,text/plain" onChange={(e) => void file(e)} data-testid="import-file" />
      </div>

      {error && <p className="field-error" role="alert" data-testid="import-error">{error}</p>}
    </>
  )
}

const targetKey = (t: Target) => (t.kind === 'existing' ? `c:${t.circuitId}` : t.kind)

function Review({ plan, targets, mine, onTargets, onBack, onGo }: {
  plan: ImportPlan; targets: Target[]; mine: readonly WithId<CircuitDoc>[]
  onTargets: (t: Target[]) => void; onBack: () => void; onGo: () => void
}) {
  const set = (i: number, t: Target) => onTargets(targets.map((x, j) => (j === i ? t : x)))
  const made = targets.filter((t) => t.kind === 'new').length
  const added = targets.filter((t) => t.kind === 'existing').length
  const named = targets.every((t) => t.kind !== 'new' || t.name.trim())
  const totals = [plural(plan.drills, 'drill'), made ? `${plural(made, 'new collection')}` : '', added ? `added to ${plural(added, 'collection')} of yours` : ''].filter(Boolean).join(' · ')
  return (
    <>
      <div className="card stack" style={{ gap: 4 }} data-testid="import-summary">
        <b>Check before importing</b>
        <span data-testid="import-totals">{totals}</span>
        <small className="muted">All private: only you see them until you make them public.</small>
      </div>

      {plan.groups.map((g, i) => (
        <GroupCard key={`${g.name}-${i}`} index={i} group={g} target={targets[i]} mine={mine} onTarget={(t) => set(i, t)} />
      ))}

      {plan.notes.length > 0 && (
        <section className="card stack imp-notes" aria-labelledby="imp-notes-h" data-testid="import-notes">
          <b id="imp-notes-h">We changed {plural(plan.notes.length, 'row')}</b>
          <ul className="stack" style={{ gap: 2 }}>
            {plan.notes.map((n, i) => <li key={i}><span className="muted">Row {n.row}:</span> {n.text}</li>)}
          </ul>
        </section>
      )}

      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn" onClick={onBack} data-testid="import-back">Back</button>
        <button type="button" className="btn btn-primary grow" disabled={!named} onClick={onGo} data-testid="import-go">
          Import {plural(plan.drills, 'drill')}
        </button>
      </div>
    </>
  )
}

function GroupCard({ index, group, target, mine, onTarget }: {
  index: number; group: ImportPlan['groups'][number]; target: Target; mine: readonly WithId<CircuitDoc>[]; onTarget: (t: Target) => void
}) {
  const id = useId()
  const fit = fits(group, target, mine)
  const over = group.drills.length - fit
  const change = (v: string) => {
    if (v === 'drills') onTarget({ kind: 'drills' })
    else if (v === 'new') onTarget({ kind: 'new', name: group.name })
    else onTarget({ kind: 'existing', circuitId: v.slice(2) })
  }
  return (
    <section className="card stack imp-group" aria-labelledby={`${id}-h`} data-testid={`import-group-${index}`}>
      <span className="row" style={{ gap: 8 }}>
        <b id={`${id}-h`} className="grow">{group.name || 'Drills on their own'}</b>
        <span className="muted">{plural(group.drills.length, 'drill')}</span>
      </span>
      <label className="label" htmlFor={`${id}-to`}>Put them in</label>
      <select id={`${id}-to`} className="input" value={targetKey(target)} onChange={(e) => change(e.target.value)} data-testid={`import-target-${index}`}>
        <option value="new">{group.name ? `A new collection, “${group.name}”` : 'A new collection'}</option>
        {mine.map((c) => <option key={c.id} value={`c:${c.id}`}>Add to “{c.name}” ({plural(c.steps.length, 'drill')})</option>)}
        <option value="drills">No collection: drills on their own</option>
      </select>
      {target.kind === 'new' && (
        <input className="input" aria-label="New collection name" maxLength={60} value={target.name} placeholder="Name the collection" onChange={(e) => onTarget({ kind: 'new', name: e.target.value })} data-testid={`import-name-${index}`} />
      )}
      {over > 0 && (
        <small className="field-error">A collection holds {MAX_STEPS} drills: {plural(over, 'drill')} won’t fit, and will be on their own in your library.</small>
      )}
      <ol className="imp-drills">
        {group.drills.map((d) => {
          const v = d.url ? parseVideo(d.url) : null
          const meta = [d.objective ? 'Objective' : '', d.text ? 'How to' : d.objective ? '' : 'Empty: fill it in later', v ? `${v.label} · ${v.site}` : '', ...d.tags.map((t) => `#${t}`)].filter(Boolean).join(' · ')
          return (
            <li key={d.row}>
              <b>{d.title}</b>
              <small className="muted">{meta}</small>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Done({ result }: { result: ImportResult }) {
  return (
    <div className="stack" style={{ gap: 12 }} data-testid="import-done">
      <div className="card stack" style={{ gap: 4 }}>
        <b>Imported {plural(result.drills, 'drill')}</b>
        <small className="muted">They’re in your library, private. Open one to add a video or make it public.</small>
      </div>
      {result.collections.length > 0 && (
        <ul className="list lx-menu">
          {result.collections.map((c) => (
            <li key={c.id}>
              <Link to={`/circuits/${encodeURIComponent(c.id)}`} className="list-row" data-testid={`import-made-${c.id}`}>
                <span className="grow stack" style={{ gap: 2 }}>
                  <b>{c.name}</b>
                  <small className="muted">{c.isNew ? 'New collection' : 'Added to'} · {plural(c.added, 'drill')}</small>
                </span>
                <span aria-hidden="true">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link to="/library" className="btn btn-primary btn-block" data-testid="import-library">Go to your library</Link>
    </div>
  )
}
