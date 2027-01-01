import { DeleteThing } from '../../ui/DeleteThing.tsx'
import { discoverNeeds, isQuickDrill, type ItemDoc, type SpriteLook, type WithId } from '@8bit/shared'
import { useId, useState } from 'react'
import { InfoTip } from '../../ui/InfoTip.tsx'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH
import {
  useDeleteItem, useEvent, useItem, useLibrary, useMe, useRemoveFromLibrary, useReport, useSaveToLibrary, useSetDiscover, useSetPublic, useSongTitle, useTopDrills, useUser, } from '../../data/hooks.ts'
import { TopDrillMark } from '../discover/TopDrillMark.tsx'
import { spotifyEmbed } from '../../media/spotify.ts'
import { DrillVideoView, videoOf } from '../../media/index.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import '../studio/studio.css'
import '../training/training.css'
import { FriendDrillHistory, MyDrillHistory } from '../library/History.tsx'
import { ownerHref, possessive } from './format.ts'
import { ShareAction } from '../../ui/ShareAction.tsx'
import { DiscoverSwitch, PublicSwitch } from './PublicSwitch.tsx'
import { isPublicItem } from './publicity.ts'


/** /c/:itemId (S7). One shared thing: play it, save it (if it's someone else's), share it. */
export function ContentView() {
  const { itemId = '' } = useParams()
  const item = useItem(itemId)
  const blocked = useBlocked() // WS-LAUNCH

  if (item.isPending) return <Screen name="content" title="Shared item"><Status loading /></Screen>
  // WS-LAUNCH: a blocked dancer's things are hidden like anything else not in your world.
  if (!item.data || (item.data.owner.kind === 'user' && blocked.isBlocked(item.data.owner.id))) {
    return (
      <Screen name="content" title="Nothing here" back="/friends">
        <Status error={item.error} />
        <p className="muted">This isn’t in your world, or its owner took it down.</p>
      </Screen>
    )
  }
  return item.data.type === 'playlist' ? <PlaylistBody item={item.data} /> : <ContentBody item={item.data} />
}

function useOwner(item: ItemDoc): { name?: string; sprite?: SpriteLook; mine: boolean; loading: boolean } {
  const me = useMe()
  const isUser = item.owner.kind === 'user'
  const user = useUser(isUser ? item.owner.id : '')
  const event = useEvent(isUser ? '' : item.owner.id)
  const mine = isUser && !!me.data && me.data.id === item.owner.id
  if (mine) return { name: me.data!.displayName, sprite: me.data!.sprite, mine, loading: false }
  // Only friends' profiles can be read: for anyone else there's no name, and none is shown.
  if (isUser) return { name: user.data?.displayName ?? item.ownerName, sprite: user.data?.sprite, mine, loading: user.isPending }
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
  const myId = useMe().data?.id ?? ''
  const back = ownerHref(item.owner)
  const meta = 'Drill'
  const top = useTopDrills().data?.find((t) => t.id === item.id)
  // Your Quick practice: just its history; nothing to share, edit or delete.
  const quick = isQuickDrill(item.id)

  return (
    <Screen
      name="content"
      title={<span className="content-head"><Icon name="drill" size={24} />{owner.mine ? 'Your drill' : owner.name ? `${possessive(owner.name)} drill` : 'Drill'}</span>}
      back={back}
      action={myId && !quick ? <ShareAction to={`/share/drill/${encodeURIComponent(item.id)}`} label="Share this drill" /> : undefined}
    >
      <div className="stack" style={{ gap: 6 }}>
        <h2 className="content-title" data-testid="content-title">{item.title}</h2>
        <span className="muted" style={{ fontSize: 14 }}>{meta}</span>
        {top && <span><TopDrillMark copies={top.copies} /></span>}
      </div>
      {!quick && <DrillVideoView video={videoOf(item)} title={item.title} editHref={owner.mine ? `/library/add?edit=${encodeURIComponent(item.id)}` : null} />}
      {(item.objective || item.text) && (
        <div className="media media-text card stack" style={{ gap: 10 }} data-testid="media-drill">
          {item.objective && (
            <div data-testid="drill-objective">
              <h3 className="drill-sub">Goal</h3>
              <p className="media-body">{item.objective}</p>
            </div>
          )}
          {item.text && (
            <div>
              {item.objective && <h3 className="drill-sub">Instructions</h3>}
              <p className="media-body">{item.text}</p>
            </div>
          )}
        </div>
      )}
      {item.song && (
        <SongLink song={item.song} />
      )}
      {(owner.mine || owner.name) && <Link to={back} className="content-owner" aria-label={owner.mine ? 'Shared by you: your studio' : `Shared by ${owner.name}: visit their studio`}>
        {owner.sprite && <Sprite look={owner.sprite} size={1} />}
        <span>{owner.mine ? 'You' : owner.name}</span>
      </Link>}
      {/* Quick practice: its tags are on each time, in its history. */}
      {item.tags.length > 0 && !isQuickDrill(item.id) && (
        <ul className="tag-list" aria-label="Tags">
          {item.tags.map((t) => <li key={t} className="tag">#{t}</li>)}
        </ul>
      )}
      {owner.mine && !quick && <MakePublic item={item} />}
      {owner.mine && !quick && <DiscoverChoice item={item} />}
      <MyDrillHistory itemId={item.id} />
      {!owner.mine && item.owner.kind === 'user' && <FriendDrillHistory uid={item.owner.id} name={owner.name ?? 'They'} itemId={item.id} />}
      <div className="grow" />
      {!owner.mine && <SaveButton item={item} quiet={!!next} />}
      {!owner.mine && !next && <EditMyCopy item={item} />}
      {next ? (
        <Link to={next} replace className="btn btn-primary btn-block" data-testid="content-done">Done</Link>
      ) : owner.mine ? (quick ? null : <OwnerActions item={item} />) : <ReportAction item={item} />}
    </Screen>
  )
}

/**
 * Someone else's drill, saved in your library: Edit tags your entry, or
 * makes your own copy for any other change (library/edit.ts).
 */
function EditMyCopy({ item }: { item: WithId<ItemDoc> }) {
  const library = useLibrary()
  if (!library.data?.some((l) => l.id === item.id)) return null
  return (
    <Link to={`/library/add?edit=${encodeURIComponent(item.id)}&back=${encodeURIComponent('/library')}`} className="btn btn-block" data-testid="content-edit">
      Edit
    </Link>
  )
}

/** "Save to my library" toggles. Saved, it shows in your library and on Practice. */
function SaveButton({ item, quiet = false }: { item: WithId<ItemDoc>; quiet?: boolean }) {
  const library = useLibrary()
  const save = useSaveToLibrary()
  const remove = useRemoveFromLibrary()
  const saved = !!library.data?.some((l) => l.id === item.id)
  const busy = save.isPending || remove.isPending || library.isPending
  const label = saved ? 'Saved to your library' : 'Save to my library'
  return (
    <div className="stack" style={{ gap: 6 }}>
      <span className="row" style={{ gap: 4 }}>
      <button
        type="button"
        className={`btn btn-block grow${quiet ? '' : ' btn-primary'}${saved ? ' btn-saved' : ''}`}
        aria-pressed={saved}
        disabled={busy}
        data-testid="save-to-library"
        onClick={() => (saved ? remove.mutate(item.id) : save.mutate({ kind: 'item', id: item.id }))}
      >
        {saved && <span aria-hidden="true">✓</span>}
        {label}
      </button>
        <InfoTip label="Save to my library">
          {saved
            ? 'It’s in your library and on Practice. Tap the button again to take it out.'
            : 'Save it to practice it, or put it in a collection.'}
        </InfoTip>
      </span>
      {(save.isError || remove.isError) && <p className="field-error" role="alert">That didn’t work. Please try again.</p>}
    </div>
  )
}

/** Your own drill: public (anyone, and on your studio's shelf) or only yours. */
function MakePublic({ item }: { item: WithId<ItemDoc> }) {
  const set = useSetPublic()
  const on = set.isPending ? !!set.variables?.pub : isPublicItem(item)
  return (
    <PublicSwitch
      on={on}
      disabled={set.isPending}
      error={set.isError ? 'That didn’t save. Please try again.' : null}
      onChange={(pub) => set.mutate({ kind: 'item', item, pub })}
    />
  )
}

/** Public, and in Discover only if you turn it on. */
function DiscoverChoice({ item }: { item: WithId<ItemDoc> }) {
  const set = useSetDiscover()
  if (!isPublicItem(item)) return null
  const on = set.isPending ? !!set.variables?.on : item.discover === true
  return (
    <DiscoverSwitch
      on={on}
      disabled={set.isPending}
      error={set.isError ? 'That didn’t save. Please try again.' : null}
      onChange={(v) => set.mutate({ kind: 'item', item, on: v })}
      needs={discoverNeeds(item)}
    />
  )
}

function OwnerActions({ item }: { item: WithId<ItemDoc> }) {
  const navigate = useNavigate()
  const del = useDeleteItem()
  return (
    <div className="stack" style={{ gap: 8 }}>
      <Link to={`/library/add?edit=${encodeURIComponent(item.id)}`} className="btn btn-block">Edit</Link>
      <DeleteThing
        what="drill"
        name={item.title}
        note="It goes from your library and your studio, and from anyone else’s library who saved it."
        testid="delete-drill"
        onDelete={async () => {
          await del.mutateAsync(item.id)
          void navigate('/library', { replace: true })
        }}
      />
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

/** The drill's song, by name when Spotify gives one (a long name is cut short). */
function SongLink({ song }: { song: string }) {
  const title = useSongTitle(song).data
  return (
    <a className="btn spotify-song" href={song} target="_blank" rel="noopener noreferrer" title={title ?? undefined} data-testid="drill-song">
      <span className="spotify-title">{title ? `♪ ${title}` : 'Practice it to its song'}</span>
      <span aria-hidden="true"> · </span>Open in Spotify
    </a>
  )
}

/** A playlist: Spotify's player right here, or a button to open any other link in its own app. */
function PlaylistBody({ item }: { item: WithId<ItemDoc> }) {
  const owner = useOwner(item)
  const back = owner.mine ? '/library' : ownerHref(item.owner)
  const embed = spotifyEmbed(item.url)
  const navigate = useNavigate()
  const del = useDeleteItem()
  return (
    <Screen
      name="content"
      title={<span className="content-head"><Icon name="playlist" size={24} />{owner.mine ? 'Your playlist' : owner.name ? `${possessive(owner.name)} playlist` : 'Playlist'}</span>}
      back={back}
    >
      <h2 className="content-title" data-testid="content-title">{item.title}</h2>
      {embed ? (
        <iframe className="spotify-embed" src={embed} title={`${item.title}: Spotify player`} loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" data-testid="playlist-player" />
      ) : (
        <a className="btn btn-primary btn-block" href={item.url} target="_blank" rel="noopener noreferrer" data-testid="playlist-open">Open playlist</a>
      )}
      {embed && <a className="btn btn-block" href={item.url} target="_blank" rel="noopener noreferrer" data-testid="playlist-open">Open in Spotify</a>}
      {(owner.mine || owner.name) && <Link to={ownerHref(item.owner)} className="content-owner" aria-label={owner.mine ? 'Added by you: your studio' : `Added by ${owner.name}: visit their studio`}>
        {owner.sprite && <Sprite look={owner.sprite} size={1} />}
        <span>{owner.mine ? 'You' : owner.name}</span>
      </Link>}
      {/* Quick practice: its tags are on each time, in its history. */}
      {item.tags.length > 0 && !isQuickDrill(item.id) && (
        <ul className="tag-list" aria-label="Tags">
          {item.tags.map((t) => <li key={t} className="tag">#{t}</li>)}
        </ul>
      )}
      <div className="grow" />
      {!owner.mine && <SaveButton item={item} />}
      {owner.mine ? (
        <div className="stack" style={{ gap: 8 }}>
          <Link to={`/library/playlist?edit=${encodeURIComponent(item.id)}`} className="btn btn-block">Edit</Link>
          <DeleteThing
            what="playlist"
            name={item.title}
            note="It goes from your library, and from anyone else’s library who saved it."
            testid="delete-playlist"
            onDelete={async () => {
              await del.mutateAsync(item.id)
              void navigate('/library', { replace: true })
            }}
          />
        </div>
      ) : <ReportAction item={item} />}
    </Screen>
  )
}
