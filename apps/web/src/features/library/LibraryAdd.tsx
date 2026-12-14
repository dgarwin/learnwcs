import { ItemType } from '@8bit/shared'
import { useState } from 'react'
import { useUnfurl } from '../../data/hooks.ts'
import { Screen } from '../../ui/Screen.tsx'

/** S20. Add something to share. WS-STUDIO builds the real form. */
export function LibraryAdd() {
  const [type, setType] = useState<ItemType>('video')
  const [url, setUrl] = useState('')
  const unfurl = useUnfurl()
  return (
    <Screen name="library-add" title="Add to your studio" back="/library">
      <div className="row wrap" role="group" aria-label="Type" style={{ gap: 8 }}>
        {ItemType.options.map((t) => (
          <button key={t} type="button" className="chip" aria-pressed={type === t} onClick={() => setType(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      <label className="field">
        <span className="label">Link</span>
        <input
          className="input"
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onBlur={() => url && unfurl.mutate(url)}
          placeholder="https://youtube.com/…"
        />
      </label>
      {unfurl.data && <p className="card muted" data-testid="unfurl-preview">{unfurl.data.title} · {unfurl.data.provider}</p>}
      {unfurl.isError && <p role="alert" className="muted">That link doesn’t look right.</p>}
      <button type="button" className="btn btn-primary btn-block" disabled>Add it</button>
    </Screen>
  )
}
