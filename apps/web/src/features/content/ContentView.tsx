import type { ItemDoc, SpriteLook, WithId } from '@8bit/shared'
import { useId, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH
import {
  useDeleteItem, useEvent, useItem, useLibrary, useMe, useRemoveFromLibrary, useReport, useSaveToLibrary, useUser,
} from '../../data/hooks.ts'
import { MediaPlayer } from '../../media/MediaPlayer.tsx'
import { Icon } from '../../pixel/icons.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import '../studio/studio.css'
import { humanDuration, ownerHref, possessive, TYPE_LABEL, TYPE_THING } from './format.ts'
import { shareLink, type ShareOutcome } from './share.ts'
import { ShareAction } from '../../ui/ShareAction.tsx'

const PROVIDER_NAME = { youtube: 'YouTube', spotify: 'Spotify', apple: 'Apple Music', instagram: 'Instagram', web: 'the web' } as const

/** /c/:itemId (S7). One shared thing: play it, save it (if it's someone else's), share it. */
export function ContentView() {
  const { itemId = '' } = useParams()
  const item = useItem(itemId)
  const blocked = useBlocked() // WS-LAUNCH

  if (item.isPending) return <Screen name="content" title="Shared item"><Status loading /></Screen>
  // WS-LAUNCH: a blocked dancer's things are hidden like anything else not in your world.
  if (!item.data || (item.data.owner.kind === 'user' && blocked.isBlocked(item.data.owner.id))) {
    return (
      <Screen name="content" title="Nothing here" back="/map">
        <Status error={item.error} />
        <p className="muted">This isn’t in your world, or its owner took it down.</p>
      </Screen>
    )
  }
  return <ContentBody item={item.data} />
}

function useOwner(item: ItemDoc): { name: string; sprite?: SpriteLook; mine: boolean; loading: boolean } {
  const me = useMe()
  const isUser = item.owner.kind === 'user'
  const user = useUser(isUser ? item.owner.id : '')
  const event = useEvent(isUser ? '' : item.owner.id)
  const mine = isUser && !!me.data && me.data.id === item.owner.id
  if (mine) return { name: me.data!.displayName, sprite: me.data!.sprite, mine, loading: false }
  if (isUser) return { name: user.data?.displayName ?? 'A dancer', sprite: user.data?.sprite, mine, loading: user.isPending }
  return { name: event.data?.name ?? 'An event', sprite: event.data?.sprite, mine, loading: event.isPending }
}

/** `?next=/path`: you came from a walkthrough (the first studio visit), and "Done" carries on there. Same-site paths only. */
function useNext(): string | null {
  const [params] = useSearchParams()
  const next = params.get('next')
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null
}

function ContentBody({ item }: { item: WithId<ItemDoc> }) {
  const owner = useOwner(item)
  const next = useNext()
  const back = ownerHref(item.owner)
  const meta = [TYPE_LABEL[item.type], humanDuration(item.durationSec), item.provider && item.url ? `from ${PROVIDER_NAME[item.provider]}` : null]
    .filter(Boolean).join(' · ')
  // The player already shows a note's or a drill's words; for links they are the owner's comment.
  const says = item.text && item.url && item.type !== 'note' && item.type !== 'drill'
  const note = item.type === 'note'

  return (
    <Screen
      name="content"
      title={<span className="content-head"><Icon name={item.type} size={24} />{owner.mine ? `Your ${TYPE_THING[item.type]}` : `${possessive(owner.name)} ${TYPE_THING[item.type]}`}</span>}
      back={back}
      action={<ShareAction onShare={() => shareItem(item)} />}
    >
      <MediaPlayer item={item} showTitle={false} />
      {!note && (
        <div className="stack" style={{ gap: 6 }}>
          <h2 className="content-title" data-testid="content-title">{item.title}</h2>
          <span className="muted" style={{ fontSize: 14 }}>{meta}</span>
        </div>
      )}
      <Link to={back} className="content-owner" aria-label={owner.mine ? 'Shared by you: your studio' : `Shared by ${owner.name}: visit their studio`}>
        {owner.sprite && <Sprite look={owner.sprite} size={1} />}
        <span>{owner.mine ? 'You' : owner.name}</span>
      </Link>
      {says && (
        <div className="content-says">
          {owner.sprite && <Sprite look={owner.sprite} size={2} />}
          <div className="stack" style={{ gap: 4 }}>
            <b style={{ fontSize: 14 }}>{owner.mine ? 'You said' : `${owner.name} says`}</b>
            <p>{item.text}</p>
          </div>
        </div>
      )}
      {item.tags.length > 0 && (
        <ul className="tag-list" aria-label="Tags">
          {item.tags.map((t) => <li key={t} className="tag">#{t}</li>)}
        </ul>
      )}
      <div className="grow" />
      {!owner.mine && <SaveButton item={item} quiet={!!next} />}
      {next ? (
        <Link to={next} replace className="btn btn-primary btn-block" data-testid="content-done">Done</Link>
      ) : owner.mine ? <OwnerActions item={item} /> : <ReportAction item={item} />}
    </Screen>
  )
}

/** "Save to my library" toggles. For a drill, saving it is also what puts it in your smart drills. */
function SaveButton({ item, quiet = false }: { item: WithId<ItemDoc>; quiet?: boolean }) {
  const library = useLibrary()
  const save = useSaveToLibrary()
  const remove = useRemoveFromLibrary()
  const saved = !!library.data?.some((l) => l.id === item.id)
  const busy = save.isPending || remove.isPending || library.isPending
  const drill = item.type === 'drill'
  const hint = useId()
  const label = saved
    ? (drill ? 'In your library and smart drills' : 'Saved to your library')
    : (drill ? 'Save to library and smart drills' : 'Save to my library')
  return (
    <div className="stack" style={{ gap: 6 }}>
      <button
        type="button"
        className={`btn btn-block${quiet ? '' : ' btn-primary'}${saved ? ' btn-saved' : ''}`}
        aria-pressed={saved}
        aria-describedby={hint}
        disabled={busy}
        data-testid="save-to-library"
        onClick={() => (saved ? remove.mutate(item.id) : save.mutate({ kind: 'item', id: item.id }))}
      >
        {saved && <span aria-hidden="true">✓</span>}
        {label}
      </button>
      <p id={hint} className="muted content-hint" aria-live="polite">
        {drill
          ? saved
            ? 'It’s in your smart-drills queue. Tap again to take it out.'
            : 'Drills you save join your smart drills: a suggestion now and then, never a chore.'
          : saved
            ? 'Find it in your library any time. Tap again to take it out.'
            : 'Keep it in your library to use in your circuits.'}
        {(save.isError || remove.isError) && ' That didn’t work. Please try again.'}
      </p>
    </div>
  )
}

const SHARE_MSG: Record<ShareOutcome, string> = {
  shared: 'Shared.',
  copied: 'Link copied.',
  cancelled: '',
  failed: 'Couldn’t share from here. Copy the address bar instead.',
}

const shareItem = async (item: WithId<ItemDoc>) => {
  const url = `${window.location.origin}/c/${encodeURIComponent(item.id)}`
  return SHARE_MSG[await shareLink({ title: item.title, text: `${item.title} on 8 Bit WCS`, url })]
}

function OwnerActions({ item }: { item: WithId<ItemDoc> }) {
  const navigate = useNavigate()
  const del = useDeleteItem()
  const me = useMe()
  const [confirm, setConfirm] = useState(false)
  if (confirm) {
    return (
      <div className="card card-outline stack" role="group" aria-label="Remove this item">
        <p>Remove “{item.title}” from your studio? Anyone who saved it will lose it from their library.</p>
        <button
          type="button"
          className="btn btn-block"
          disabled={del.isPending}
          onClick={async () => {
            await del.mutateAsync(item.id)
            void navigate(me.data ? `/s/${me.data.id}` : '/', { replace: true })
          }}
        >
          Yes, remove it
        </button>
        <button type="button" className="btn btn-block" onClick={() => setConfirm(false)}>Keep it</button>
        {del.isError && <p role="alert" className="muted">That didn’t work. Please try again.</p>}
      </div>
    )
  }
  return (
    <div className="row">
      <Link to={`/library/add?edit=${encodeURIComponent(item.id)}`} className="btn grow">Edit</Link>
      <button type="button" className="btn grow" onClick={() => setConfirm(true)}>Remove</button>
    </div>
  )
}

const REASONS = ['Not about dancing', 'Unkind or unsafe', 'Spam or a scam', 'Something else']

function ReportAction({ item }: { item: WithId<ItemDoc> }) {
  const report = useReport()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState(REASONS[0])
  const id = useId()
  if (report.isSuccess) return <p className="muted content-hint" role="status">Thanks for telling us. We’ll take a look.</p>
  if (!open) return <button type="button" className="btn btn-block" onClick={() => setOpen(true)}>Report</button>
  return (
    <form
      className="card card-outline stack"
      aria-label="Report this item"
      onSubmit={(e) => {
        e.preventDefault()
        report.mutate({ targetKind: 'item', id: item.id, reason })
      }}
    >
      <label className="field" htmlFor={id}>
        <span className="label">What’s wrong?</span>
        <select id={id} className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
          {REASONS.map((r) => <option key={r}>{r}</option>)}
        </select>
      </label>
      <button type="submit" className="btn btn-block" disabled={report.isPending}>Send report</button>
      <button type="button" className="btn btn-block" onClick={() => setOpen(false)}>Never mind</button>
      {report.isError && <p role="alert" className="muted">That didn’t send. Please try again.</p>}
    </form>
  )
}
