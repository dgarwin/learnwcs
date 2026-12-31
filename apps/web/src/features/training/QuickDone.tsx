// The end of Quick practice: the drill you made up on the spot is saved
// nowhere yet. Keep it as a new drill in your library (a name, and the
// objective you practiced), or log the practice without one.
import { useId, useState } from 'react'
import { useSaveItem, useSaveToLibrary } from '../../data/hooks.ts'
import { ScreenHead } from '../../ui/ScreenHead.tsx'
import { TakeList } from './CameraStage.tsx'
import { unsavedTakes, type Take } from './camera.ts'

const MAX_TITLE = 100

export function QuickDone({ objective, takes, onSaved, onLog }: {
  objective: string
  takes: Take[]
  onSaved: (itemId: string) => void
  onLog: () => void
}) {
  const saveItem = useSaveItem()
  const toLibrary = useSaveToLibrary()
  const [title, setTitle] = useState(() => objective.slice(0, MAX_TITLE))
  const [error, setError] = useState<string | null>(null)
  const nameId = useId()
  const busy = saveItem.isPending || toLibrary.isPending

  const save = async () => {
    // No name given: it's a Quick Practice.
    const t = title.trim() || 'Quick Practice'
    setError(null)
    try {
      const d = await saveItem.mutateAsync({
        input: { type: 'drill', title: t, ...(objective ? { objective } : {}), tags: [], inStudio: false, visibility: 'private' },
      })
      await toLibrary.mutateAsync({ kind: 'item', id: d.id, tags: [] })
      onSaved(d.id)
    } catch {
      setError('That didn’t save. Please try again.')
    }
  }

  return (
    <main className="screen session-done" data-testid="screen-quick-done">
      <ScreenHead />
      <span className="eyebrow">NICE WORK</span>
      <h1 className="done-title">Keep this drill?</h1>
      {objective && <p className="muted" data-testid="quick-objective-done"><b>Objective:</b> {objective}</p>}
      {/* Only the ones not on the phone yet (a save cancelled or failed): the rest saved as they ended. */}
      {unsavedTakes(takes).length > 0 && (
        <section className="card stack" style={{ gap: 8 }} aria-labelledby="quick-takes" data-testid="done-takes">
          <h2 id="quick-takes" className="rate-head">Your videos</h2>
          <TakeList takes={unsavedTakes(takes)} withTitles />
        </section>
      )}
      <section className="card stack" style={{ gap: 8 }} aria-labelledby="quick-save">
        <h2 id="quick-save" className="rate-head">Save it as a new drill</h2>
        <label htmlFor={nameId} className="label">Name</label>
        <input
          id={nameId}
          className="input"
          value={title}
          maxLength={MAX_TITLE}
          placeholder="Quick Practice"
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={!!error}
          data-testid="quick-name"
        />
        {error && <span className="field-error" role="alert">{error}</span>}
        <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => void save()} data-testid="quick-save">
          {busy ? 'Saving…' : 'Save drill'}
        </button>
      </section>
      <button type="button" className="btn btn-block" disabled={busy} onClick={onLog} data-testid="quick-log">Log it without saving</button>
    </main>
  )
}
