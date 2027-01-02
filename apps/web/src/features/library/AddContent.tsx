import { DeleteThing } from '../../ui/DeleteThing.tsx'
import { InfoTip } from '../../ui/InfoTip.tsx'
import { DiscoverSwitch, PublicSwitch } from '../content/PublicSwitch.tsx'
import { linkId } from '../content/publicity.ts'
import { discoverNeeds, isSpecialTag, SPECIAL_TAGS, type ItemDoc, type WithId } from '@8bit/shared'
import { useId, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useDeleteItem, useItem, useLibrary, useMe, useRemoveFromLibrary, useSaveItem, useSaveToLibrary, useUnshare } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { itemHref } from '../content/format.ts'
import '../studio/studio.css'
import {
  addTag, emptyForm, formFromItem, MAX_TAGS, removeTag, toItemInput, validateForm,
  type AddContentForm, type FormErrors,
} from './addContentForm.ts'
import { entryTagsFor, startTags } from './edit.ts'
import type { ItemInput } from '../../data/client.ts'

/**
 * /library/add (S20) adds a drill, and /library/add?edit=<id> changes one:
 * yours in place, or, for one in your library that someone else made, your
 * tags on it or your own copy of it (edit.ts). Drills are the only kind of
 * item: a video, song or note saved before they were removed can't be edited.
 */
export function AddContent() {
  const [params] = useSearchParams()
  const editId = params.get('edit') ?? ''
  const item = useItem(editId)
  const me = useMe()
  const library = useLibrary()

  if (editId) {
    if (item.isPending || me.isPending || library.isPending) return <Screen name="library-add" title="Edit"><Status loading /></Screen>
    const it = item.data
    const entry = library.data?.find((l) => l.kind === 'item' && l.id === editId)
    const mine = !!it && it.owner.kind === 'user' && it.owner.id === me.data?.id
    if (!it || it.type !== 'drill' || (!mine && !entry)) {
      return (
        <Screen name="library-add" title="Can’t edit this" back="/library">
          <p className="muted">You can only edit drills you made yourself, or drills in your library.</p>
        </Screen>
      )
    }
    const initial = { ...formFromItem(it), tags: startTags(it.tags, entry?.tags ?? []) }
    if (mine) return <AddContentFormView key={it.id} initial={initial} itemId={it.id} inLibrary={!!entry} />
    // Someone else's: the copy stays out of your studio, like everything you add for training.
    return <AddContentFormView key={it.id} initial={{ ...initial, isPublic: false, discover: false }} copyOf={it} />
  }
  // From À la carte: a drill or video for your own training. Training and your studio are separate, so it stays out of the studio.
  if (params.get('for') === 'train') return <AddContentFormView initial={emptyForm()} forTrain />
  return <AddContentFormView initial={emptyForm()} />
}

/** Where Back goes when adding: `?back=` (an in-app path, e.g. your studio), else the library. */
function backOf(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/library'
}

/** The fields that make a thing what it is: changing any of these on someone else's makes a copy. */
function sameContent(a: ItemInput, b: ItemInput): boolean {
  return a.title === b.title && (a.url ?? '') === (b.url ?? '') && (a.text ?? '') === (b.text ?? '') && (a.objective ?? '') === (b.objective ?? '') && a.durationSec === b.durationSec
}

function AddContentFormView({ initial, itemId, inLibrary = false, copyOf, forTrain = false }: {
  initial: AddContentForm
  /** Editing my own item. */
  itemId?: string
  /** It is in my library too, so my entry's tags follow the item's. */
  inLibrary?: boolean
  /** Editing someone else's item from my library. */
  copyOf?: WithId<ItemDoc>
  forTrain?: boolean
}) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [form, setForm] = useState<AddContentForm>(initial)
  const [errors, setErrors] = useState<FormErrors>({})
  const [tagDraft, setTagDraft] = useState('')
  const [tagError, setTagError] = useState<string | undefined>()
  const save = useSaveItem()
  const toLibrary = useSaveToLibrary()
  const unLibrary = useRemoveFromLibrary()
  const library = useLibrary()
  const unshare = useUnshare()
  const meId = useMe().data?.id
  const ids = { video: useId(), song: useId(), title: useId(), objective: useId(), text: useId(), tag: useId(), vis: useId() }
  const editing = !!itemId || !!copyOf
  // Training things (drills you add, copies of others') stay out of the studio: no studio or visibility settings.
  const trainOnly = forTrain || !!copyOf
  const backTo = params.get('back')
  const doneHref = (id: string) => (backTo ? backOf(backTo) : itemHref(id))

  const set = (patch: Partial<AddContentForm>) => setForm((f) => ({ ...f, ...patch }))

  function commitTag(raw = tagDraft) {
    const r = addTag(form.tags, raw)
    set({ tags: r.tags })
    setTagError(r.error)
    if (!r.error) setTagDraft('')
  }

  async function submit() {
    // A half-typed tag counts.
    const tags = tagDraft.trim() ? addTag(form.tags, tagDraft).tags : form.tags
    const f = { ...form, tags }
    setForm(f)
    setTagDraft('')
    // Someone else's drill with only my tags changed: nothing of theirs changes, so only the tags are saved.
    const tagsOnly = copyOf && sameContent(toItemInput(f), toItemInput(formFromItem(copyOf))) ? entryTagsFor(copyOf.tags, f.tags) : null
    if (copyOf && tagsOnly) {
      setErrors({})
      try {
        await toLibrary.mutateAsync({ kind: 'item', id: copyOf.id, tags: tagsOnly })
        return void navigate(backOf(backTo), { replace: true })
      } catch {
        return setErrors({ title: 'That didn’t save. Please try again.' })
      }
    }
    const v = validateForm(f)
    if (!v.ok) {
      setErrors(v.errors)
      return
    }
    setErrors({})
    try {
      if (copyOf) {
        // Only tags changed: keep theirs, with my tags on my library entry. Anything else: my own copy takes its place.
        const entryTags = sameContent(v.input, toItemInput(formFromItem(copyOf))) ? entryTagsFor(copyOf.tags, v.input.tags) : null
        if (entryTags) {
          await toLibrary.mutateAsync({ kind: 'item', id: copyOf.id, tags: entryTags })
          return void navigate(backOf(backTo), { replace: true })
        }
        const copy = await save.mutateAsync({ input: v.input })
        await toLibrary.mutateAsync({ kind: 'item', id: copy.id, tags: copy.tags })
        // Theirs leaves your library, unless one of your circuits still uses it: a circuit's drills stay with it.
        const inACircuit = (library.data ?? []).some((l) => l.circuit?.steps.some((st) => st.itemId === copyOf.id))
        if (!inACircuit) await unLibrary.mutateAsync(copyOf.id)
        return void navigate(backOf(backTo), { replace: true })
      }
      const saved = await save.mutateAsync({ input: v.input, itemId })
      // Made private: its share link stops working.
      if (itemId && initial.isPublic && !f.isPublic && meId) await unshare.mutateAsync(linkId('d', meId, itemId))
      // My entry's tags follow the item's, so a tag taken off here is gone from the library too.
      if (itemId && inLibrary) await toLibrary.mutateAsync({ kind: 'item', id: itemId, tags: saved.tags })
      if (forTrain) {
        await toLibrary.mutateAsync({ kind: 'item', id: saved.id, tags: saved.tags })
        return void navigate('/library', { replace: true })
      }
      void navigate(doneHref(saved.id), { replace: true })
    } catch {
      setErrors({ title: 'That didn’t save. Please try again.' })
    }
  }

  return (
    <Screen
      name="library-add"
      title={editing ? 'Edit drill' : 'Add a drill'}
      back={backTo ? backOf(backTo) : itemId ? itemHref(itemId) : '/library'}
    >
      {copyOf && (
        <p className="muted content-hint" data-testid="copy-note">
          Someone else made this. Your tags are just for you; any other change saves your own copy in your library, and theirs stays as it is.
        </p>
      )}
      <form
        className="stack"
        style={{ gap: 14 }}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="field">
          <label htmlFor={ids.title} className="label">Name</label>
          <input
            id={ids.title}
            className="input"
            value={form.title}
            maxLength={100}
            placeholder="Anchor triples"
            aria-invalid={!!errors.title}
            aria-describedby={errors.title ? `${ids.title}-err` : undefined}
            onChange={(e) => set({ title: e.target.value })}
          />
          {errors.title && <span id={`${ids.title}-err`} className="field-error">{errors.title}</span>}
        </div>

        <div className="field">
          <span className="label-row">
            <label htmlFor={ids.objective} className="label">Goal</label>
            <InfoTip label="Goal">What this drill is for: the one thing to get better at, like “keep my frame steady through the anchor”.</InfoTip>
          </span>
          <textarea
            id={ids.objective}
            className="input textarea"
            rows={2}
            value={form.objective}
            maxLength={300}
            placeholder="Keep my frame steady through the anchor"
            aria-invalid={!!errors.objective}
            aria-describedby={errors.objective ? `${ids.objective}-err` : undefined}
            onChange={(e) => set({ objective: e.target.value })}
            data-testid="drill-objective-input"
          />
          {errors.objective && <span id={`${ids.objective}-err`} className="field-error">{errors.objective}</span>}
        </div>

        <div className="field">
          <span className="label-row">
            <label htmlFor={ids.text} className="label">Instructions</label>
            <InfoTip label="Instructions">How to do the drill, step by step: what to practise, for how long, and what to pay attention to. It shows with the drill when you practise.</InfoTip>
          </span>
          <textarea
            id={ids.text}
            className="input textarea"
            rows={3}
            value={form.text}
            maxLength={2000}
            aria-invalid={!!errors.text}
            aria-describedby={errors.text ? `${ids.text}-err` : undefined}
            onChange={(e) => set({ text: e.target.value })}
          />
          {errors.text && <span id={`${ids.text}-err`} className="field-error">{errors.text}</span>}
        </div>


        <div className="field">
          <span className="label-row">
            <label htmlFor={ids.video} className="label">Link (optional)</label>
            <InfoTip label="Link">A video, photo or doc: YouTube, Instagram, TikTok, Vimeo, Google Drive or Photos, or any web page. It shows here when the site allows.</InfoTip>
          </span>
          <input
            id={ids.video}
            className="input"
            type="url"
            inputMode="url"
            autoComplete="off"
            value={form.video}
            placeholder="https://youtu.be/…"
            aria-invalid={!!errors.video}
            aria-describedby={errors.video ? `${ids.video}-err` : undefined}
            onChange={(e) => set({ video: e.target.value })}
            data-testid="drill-video-url"
          />
          {errors.video && <span id={`${ids.video}-err`} className="field-error">{errors.video}</span>}
        </div>

        <div className="field">
          <span className="label-row">
            <label htmlFor={ids.song} className="label">Song (optional)</label>
            <InfoTip label="Song">A Spotify song, album or playlist to practice it to. In Spotify, tap Share, then Copy link.</InfoTip>
          </span>
          <input
            id={ids.song}
            className="input"
            type="url"
            inputMode="url"
            autoComplete="off"
            value={form.song}
            placeholder="https://open.spotify.com/track/…"
            aria-invalid={!!errors.song}
            aria-describedby={errors.song ? `${ids.song}-err` : undefined}
            onChange={(e) => set({ song: e.target.value })}
            data-testid="drill-song-url"
          />
          {errors.song && <span id={`${ids.song}-err`} className="field-error">{errors.song}</span>}
        </div>

        {/* Discover's five tags: tap to choose, nothing to type, so only these five go in. */}
        <div className="field" role="group" aria-labelledby={`${ids.tag}-key`}>
          <span className="label-row">
            <span id={`${ids.tag}-key`} className="label">Discover tags</span>
            <InfoTip label="Discover tags">Discover tags are designed to capture most things to train and are necessary for a drill to show up under Discover.</InfoTip>
          </span>
          <div className="row key-tags" style={{ gap: 8, flexWrap: 'wrap' }}>
            {SPECIAL_TAGS.map((t) => {
              const on = form.tags.includes(t)
              return (
                <button key={t} type="button" className="chip" aria-pressed={on} data-testid={`key-tag-${t}`}
                  disabled={!on && form.tags.length >= MAX_TAGS}
                  onClick={() => set({ tags: on ? removeTag(form.tags, t) : [...form.tags, t] })}>
                  #{t}
                </button>
              )
            })}
          </div>
        </div>

        <div className="field">
          <span className="label-row">
            <label htmlFor={ids.tag} className="label">Other tags</label>
            <InfoTip label="Other tags">Add any custom tags you like to help organize content.</InfoTip>
          </span>
          {form.tags.some((t) => !isSpecialTag(t)) && (
            <ul className="tag-list" aria-label="Chosen tags" data-testid="tag-chips">
              {form.tags.filter((t) => !isSpecialTag(t)).map((t) => (
                <li key={t}>
                  <button type="button" className="tag-chip" aria-label={`Remove tag ${t}`} onClick={() => set({ tags: removeTag(form.tags, t) })}>
                    #{t} <span aria-hidden="true">×</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="row" style={{ gap: 8 }}>
            <input
              id={ids.tag}
              className="input grow"
              value={tagDraft}
              placeholder="anchor"
              disabled={form.tags.length >= MAX_TAGS}
              aria-describedby={tagError || errors.tags ? `${ids.tag}-msg` : undefined}
              onChange={(e) => {
                const v = e.target.value
                if (/[,\s]$/.test(v) && v.trim()) commitTag(v)
                else setTagDraft(v)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commitTag()
                }
              }}
            />
            <button type="button" className="btn" onClick={() => commitTag()} disabled={!tagDraft.trim() || form.tags.length >= MAX_TAGS}>
              Add tag
            </button>
          </div>
          {(tagError || errors.tags) && <span id={`${ids.tag}-msg`} className="field-error">{tagError ?? errors.tags}</span>}
        </div>

        {!trainOnly && (<>
        <PublicSwitch on={form.isPublic} onChange={(isPublic) => set({ isPublic })} testid="drill-public" />
        {form.isPublic && <DiscoverSwitch on={form.discover} onChange={(discover) => set({ discover })} needs={discoverNeeds({ type: 'drill', url: form.video.trim() || undefined, text: form.text, tags: form.tags })} />}
        </>)}

        <button type="submit" className="btn btn-primary btn-block" disabled={save.isPending || toLibrary.isPending || unLibrary.isPending}>
          {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Add drill'}
        </button>
        {itemId && <DeleteDrill id={itemId} title={form.title} />}
      </form>
    </Screen>
  )
}

/** Editing your own drill: delete it from here too. */
function DeleteDrill({ id, title }: { id: string; title: string }) {
  const del = useDeleteItem()
  const navigate = useNavigate()
  return (
    <DeleteThing
      what="drill"
      name={title || 'this drill'}
      note="It goes from your library and your studio, and from anyone else’s library who saved it."
      testid="delete-drill"
      onDelete={async () => {
        await del.mutateAsync(id)
        void navigate('/library', { replace: true })
      }}
    />
  )
}
