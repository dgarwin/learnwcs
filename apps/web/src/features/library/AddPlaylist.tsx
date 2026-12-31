// /library/playlist adds a playlist to your library: its link and a name.
// A Spotify link plays right here (and on its page); any other link opens in
// its own app. /library/playlist?edit=<id> changes one you added.
import type { ItemDoc, WithId } from '@8bit/shared'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useItem, useMe, useSaveItem, useSaveToLibrary, useSongTitle } from '../../data/hooks.ts'
import { playlistUrl, spotifyEmbed } from '../../media/spotify.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { PublicSwitch } from '../content/PublicSwitch.tsx'
import { isPublicItem, itemPublicity } from '../content/publicity.ts'
import '../training/training.css'

export function AddPlaylist() {
  const [params] = useSearchParams()
  const editId = params.get('edit') ?? ''
  const item = useItem(editId)
  const me = useMe()
  if (!editId) return <PlaylistForm />
  if (item.isPending || me.isPending) return <Screen name="playlist-add" title="Edit playlist"><Status loading /></Screen>
  const it = item.data
  if (!it || it.type !== 'playlist' || it.owner.kind !== 'user' || it.owner.id !== me.data?.id) {
    return (
      <Screen name="playlist-add" title="Can’t edit this" back="/library">
        <p className="muted">You can only edit playlists you added.</p>
      </Screen>
    )
  }
  return <PlaylistForm key={it.id} editing={it} />
}

function PlaylistForm({ editing }: { editing?: WithId<ItemDoc> }) {
  const navigate = useNavigate()
  const save = useSaveItem()
  const toLibrary = useSaveToLibrary()
  const [link, setLink] = useState(editing?.url ?? '')
  const [name, setName] = useState(editing?.title ?? '')
  const [pub, setPub] = useState(editing ? isPublicItem(editing) : false)
  const [tried, setTried] = useState(false)
  const url = playlistUrl(link)
  const embed = spotifyEmbed(url)
  // A Spotify link fills in its name, until you type one.
  const spotifyName = useSongTitle(embed ? url! : undefined).data
  const title = (name.trim() || spotifyName || '').slice(0, 100)
  const linkError = tried && !url ? 'Paste a link that starts with https://' : null
  const nameError = tried && !title ? 'Give it a name' : null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!url || !title) return
    const saved = await save.mutateAsync({
      input: {
        type: 'playlist',
        url,
        title,
        tags: editing?.tags ?? [],
        ...itemPublicity(pub),
      },
      itemId: editing?.id,
    })
    if (!editing) await toLibrary.mutateAsync({ kind: 'item', id: saved.id })
    void navigate(`/c/${encodeURIComponent(saved.id)}`, { replace: true })
  }

  return (
    <Screen name="playlist-add" title={editing ? 'Edit playlist' : 'Add a playlist'} back={editing ? `/c/${encodeURIComponent(editing.id)}` : '/library'}>
      <form className="stack" style={{ gap: 12 }} onSubmit={(e) => void submit(e)} noValidate>
        <label className="stack" style={{ gap: 4 }}>
          <b>Link</b>
          <input
            className="input"
            type="url"
            inputMode="url"
            placeholder="https://open.spotify.com/playlist/…"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            aria-invalid={!!linkError}
            data-testid="playlist-link"
          />
          <span className="muted" style={{ fontSize: 13 }}>{linkError ?? 'Spotify playlists play right in the app. Other links open in their own app.'}</span>
        </label>
        {embed && <iframe className="spotify-embed" src={embed} title="Spotify player" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" data-testid="playlist-preview" />}
        <label className="stack" style={{ gap: 4 }}>
          <b>Name</b>
          <input className="input" value={name} placeholder={spotifyName ?? undefined} maxLength={100} onChange={(e) => setName(e.target.value)} aria-invalid={!!nameError} data-testid="playlist-name" />
          {nameError && <span className="muted" style={{ fontSize: 13 }}>{nameError}</span>}
        </label>
        <PublicSwitch on={pub} onChange={setPub} testid="playlist-public" />
        {save.isError && <p role="alert" style={{ margin: 0 }}>It didn’t save. Try again.</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={save.isPending || toLibrary.isPending} data-testid="playlist-save">
          {editing ? 'Save playlist' : 'Add to my library'}
        </button>
      </form>
    </Screen>
  )
}
