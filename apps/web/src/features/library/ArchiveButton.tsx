import { useId } from 'react'
import { useArchive, useLibrary } from '../../data/hooks.ts'

/**
 * Archive a drill or collection in your library: it's kept (and its history),
 * but out of the library list and practice, under Archived, until you restore
 * it. Nothing shows unless it's in your library.
 */
export function ArchiveButton({ id, what }: { id: string; what: 'drill' | 'collection' }) {
  const library = useLibrary()
  const archive = useArchive()
  const hint = useId()
  const entry = library.data?.find((l) => l.id === id)
  if (!entry) return null
  const archived = !!entry.archivedAt
  return (
    <div className="stack" style={{ gap: 6 }}>
      <button
        type="button"
        className="btn btn-block"
        aria-describedby={hint}
        disabled={archive.isPending}
        onClick={() => archive.mutate({ id, archived: !archived })}
        data-testid="archive"
      >
        {archived ? `Restore this ${what}` : `Archive this ${what}`}
      </button>
      <p id={hint} className="muted content-hint" aria-live="polite">
        {archived
          ? 'It’s archived: out of your library and practice. Restore it to bring it back.'
          : 'Archived, it’s kept but out of your library and practice, under Archived in your library.'}
        {archive.isError && ' That didn’t work. Please try again.'}
      </p>
    </div>
  )
}
