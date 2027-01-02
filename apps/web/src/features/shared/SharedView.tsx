// /shared/:shareId: a drill or collection someone shared by link. Opens for
// anyone, signed in or not. Signed in, you can save your own copy; otherwise
// a collection asks you to make an account (it comes back here and saves).
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import type { ShareDoc } from '@8bit/shared'
import { useDataClient } from '../../data/context.ts'
import { useMe, useShared } from '../../data/hooks.ts'
import { DrillVideoView, videoOf } from '../../media/index.ts'
import { MovingSprite } from '../../pixel/MovingSprite.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { plural } from '../ranks/progress.ts'
import { saveSharedCopy } from './links.ts'
import { AFTER_LOGIN } from './afterLogin.ts'
import '../training/training.css'

export function SharedView() {
  const { shareId = '' } = useParams()
  const shared = useShared(shareId)
  const s = shared.data
  return (
    <Screen name="shared" title={s ? (s.kind === 'drill' ? 'A shared drill' : 'A shared collection') : 'Shared with you'} back="/">
      <Status loading={shared.isPending} error={shared.error} />
      {s === null && <p className="card">This link doesn’t work any more. Ask whoever sent it to share it again.</p>}
      {s && <SharedBody s={s} shareId={shareId} />}
    </Screen>
  )
}

function SharedBody({ s, shareId }: { s: ShareDoc; shareId: string }) {
  return (
    <>
      <div className="row card" style={{ gap: 12, alignItems: 'center' }} data-testid="shared-by">
        <span data-move={s.by.move ?? ''}><MovingSprite look={s.by.sprite} move={s.by.move} size={2} aria-label={`${s.by.name}’s dancer`} /></span>
        <span><b>{s.by.name}</b> shared this {s.kind === 'drill' ? 'drill' : 'collection'} with you.</span>
      </div>
      <div className="stack" style={{ gap: 4 }}>
        <h2 className="content-title" data-testid="shared-title">{s.title}</h2>
        <span className="muted">{s.kind === 'drill' ? 'Drill' : plural(s.drills.length, 'drill')}</span>
      </div>
      {s.kind === 'drill' ? (
        <>
          <DrillVideoView video={videoOf(s.drills[0])} title={s.title} />
          {s.drills[0].objective && <p className="content-text" data-testid="shared-goal"><b>Goal:</b> {s.drills[0].objective}</p>}
          {s.drills[0].text && <p className="content-text" style={{ whiteSpace: 'pre-wrap' }}>{s.drills[0].text}</p>}
        </>
      ) : (
        <ol className="stack circuit-drills" aria-label="Drills, in order" data-testid="shared-drills">
          {s.drills.map((d, i) => (
            <li key={i} className="lib-row lib-row-item">
              <details>
                <summary className="row" style={{ gap: 8 }}>
                  <span className="muted">{i + 1}.</span>
                  <b className="grow">{d.title}</b>
                </summary>
                <div className="stack" style={{ gap: 8, marginTop: 8 }}>
                  {d.url && <DrillVideoView video={videoOf(d)} title={d.title} />}
                  {d.objective && <p className="content-text" style={{ margin: 0 }}><b>Goal:</b> {d.objective}</p>}
                  {d.text && <p className="content-text" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{d.text}</p>}
                  {!d.url && !d.text && !d.objective && <span className="muted">No video or notes for this one.</span>}
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
      <Link to={`/train/play?shared=${encodeURIComponent(shareId)}`} className="btn btn-primary btn-block" data-testid="shared-practice">
        Practice now{s.kind === 'collection' ? ` · ${plural(s.drills.length, 'drill')}` : ''}
      </Link>
      <SaveOrJoin s={s} shareId={shareId} />
    </>
  )
}

/** Signed in: save your own copy (straight away when you just made your account). Else: make one. */
function SaveOrJoin({ s, shareId }: { s: ShareDoc; shareId: string }) {
  const me = useMe()
  const client = useDataClient()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [state, setState] = useState<{ kind: 'idle' | 'saving' | 'error' } | { kind: 'saved'; href: string }>({ kind: 'idle' })
  const auto = useRef(false)
  const noun = s.kind === 'drill' ? 'drill' : 'collection'

  const save = async () => {
    if (state.kind === 'saving') return
    setState({ kind: 'saving' })
    try {
      const href = await saveSharedCopy(client, s)
      await qc.invalidateQueries({ queryKey: ['library'] })
      setState({ kind: 'saved', href })
    } catch {
      setState({ kind: 'error' })
    }
  }

  // Back from making an account (or logging in): save it once, without a tap.
  useEffect(() => {
    if (!me.data || params.get('save') !== '1' || auto.current) return
    auto.current = true
    void navigate(`/shared/${encodeURIComponent(shareId)}`, { replace: true })
    void save()
  })

  if (me.isPending) return null
  if (me.data) {
    if (state.kind === 'saved') {
      return (
        <div className="card stack" role="status" data-testid="shared-saved">
          <b>Saved to your library.</b>
          <Link to={state.href} className="btn btn-block">Open my copy</Link>
        </div>
      )
    }
    return (
      <div className="stack" style={{ gap: 6 }}>
        {state.kind === 'error' && <p className="muted" role="alert">That didn’t save. Try again in a moment.</p>}
        <button type="button" className="btn btn-block" disabled={state.kind === 'saving'} onClick={() => void save()} data-testid="shared-save">
          {state.kind === 'saving' ? 'Saving…' : `Save this ${noun} to my library`}
        </button>
        <small className="muted">You get your own copy to change; theirs stays as it is.</small>
      </div>
    )
  }
  const handle = /^[a-z0-9_]{3,20}$/.test(s.by.handle) ? `&from=${encodeURIComponent(s.by.handle)}` : ''
  return (
    <div className={`card stack${s.kind === 'collection' ? ' shared-join' : ''}`} style={{ gap: 8 }} data-testid="shared-join">
      <b>Keep this {s.kind === 'collection' ? 'collection' : 'drill'}</b>
      <span className="muted">
        Make a free account to save it to your library, count your practice days, rate how each drill feels, and see what to practice next.
        {handle && ` You’ll be friends with ${s.by.name} too.`}
      </span>
      <Link to={`/start?shared=${encodeURIComponent(shareId)}${handle}&via=link`} className="btn btn-block" data-testid="shared-signup">
        Make my account
      </Link>
      <button
        type="button"
        className="btn btn-block"
        onClick={() => {
          localStorage.setItem(AFTER_LOGIN, `/shared/${encodeURIComponent(shareId)}?save=1`)
          void navigate('/login')
        }}
        data-testid="shared-login"
      >
        I already have an account
      </button>
    </div>
  )
}
