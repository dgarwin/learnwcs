import { useState } from 'react'
import type { LibraryEntry } from '../../data/client.ts'
import { tagsOf } from './filter.ts'

const SHOWN = 6

/**
 * Quick tag filters for the library and Practice: the most used tags, each
 * with how many have it, wrapping onto a second line rather than scrolling
 * out of sight. More shows the rest. Tap a tag to filter by it, again to clear.
 */
export function TagChips({ entries, tag, onTag, testid = 'tag-chips' }: {
  entries: readonly LibraryEntry[]
  tag: string | null
  onTag: (tag: string | null) => void
  testid?: string
}) {
  const [all, setAll] = useState(false)
  const counts = new Map<string, number>()
  for (const e of entries) for (const t of tagsOf(e)) counts.set(t, (counts.get(t) ?? 0) + 1)
  const tags = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
  if (tags.length === 0) return null
  let shown = all ? tags : tags.slice(0, SHOWN)
  // The one you picked stays in view.
  if (tag && !shown.includes(tag) && tags.includes(tag)) shown = [...shown, tag]
  const more = tags.length - SHOWN
  return (
    <div className="tag-chips" role="group" aria-label="Tags" data-testid={testid}>
      {shown.map((t) => (
        <button key={t} type="button" className="lib-tag" aria-pressed={tag === t} onClick={() => onTag(tag === t ? null : t)}>
          #{t} <span className="tag-n">{counts.get(t)}</span>
        </button>
      ))}
      {more > 0 && (
        <button type="button" className="lib-tag tag-more" aria-expanded={all} onClick={() => setAll(!all)} data-testid={`${testid}-more`}>
          {all ? 'Fewer' : `+${more} more`}
        </button>
      )}
    </div>
  )
}
