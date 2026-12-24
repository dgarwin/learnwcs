import { ItemType } from '@8bit/shared'
import type { ItemDoc, UnfurlResult, WithId } from '@8bit/shared'
import { useId, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useItem, useLibrary, useMe, useRemoveFromLibrary, useSaveItem, useSaveToLibrary, useUnfurl } from '../../data/hooks.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { humanDuration, itemHref, TYPE_LABEL } from '../content/format.ts'
import '../studio/studio.css'
import {
  addTag, emptyForm, formFromItem, MAX_TAGS, NEEDS_LINK, normalizeLink, prefillFromUnfurl, removeTag, toItemInput, validateForm,
  type AddContentForm, type FormErrors,
} from './addContentForm.ts'
import { entryTagsFor, startTags } from './edit.ts'
import type { ItemInput } from '../../data/client.ts'

/**
 * /library/add (S20), and /library/add?edit=<id> to change something: yours in
 * place, or, for something in your library that someone else made, your tags
 * on it or your own copy of it (edit.ts).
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
    if (!it || (!mine && !entry)) {
      return (
        <Screen name="library-add" title="Can’t edit this" back="/library">
          <p className="muted">You can only edit things you shared yourself, or things in your library.</p>
        </Screen>
      )
    }
    const initial = { ...formFromItem(it), tags: startTags(it.tags, entry?.tags ?? []) }
    if (mine) return <AddContentFormView key={it.id} initial={initial} itemId={it.id} inLibrary={!!entry} />
    // Someone else's: the copy stays out of your studio, like everything you add for training.
    return <AddContentFormView key={it.id} initial={{ ...initial, inStudio: false, visibility: 'friends' }} copyOf={it} />
  }
  // From À la carte: a drill or video for your own training. Training and your studio are separate, so it stays out of the studio.
  if (params.get('for') === 'train') return <AddContentFormView initial={{ ...emptyForm(), type: 'drill', inStudio: false }} forTrain />
  return <AddContentFormView initial={emptyForm()} />
}

/** What you can add for training: the kinds À la carte lists. */
const TRAIN_TYPES = ['drill', 'video'] as const

/** Where Back goes when adding: `?back=` (an in-app path, e.g. your studio), else the library. */
function backOf(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/library'
}

/** The fields that make a thing what it is: changing any of these on someone else's makes a copy. */
function sameContent(a: ItemInput, b: ItemInput): boolean {
  return a.type === b.type && a.url === b.url && a.title === b.title && (a.text ?? '') === (b.text ?? '') && a.durationSec === b.durationSec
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
  const [preview, setPreview] = useState<UnfurlResult | null>(null)
  const [unfurlNote, setUnfurlNote] = useState<string | null>(null)
  const lastUnfurled = useRef<string | null>(initial.link ? normalizeLink(initial.link) : null)
  const unfurl = useUnfurl()
  const save = useSaveItem()
  const toLibrary = useSaveToLibrary()
  const unLibrary = useRemoveFromLibrary()
  const library = useLibrary()
  const ids = { link: useId(), title: useId(), text: useId(), dur: useId(), tag: useId(), vis: useId() }
  const editing = !!itemId || !!copyOf
  // Training things (drills you add, copies of others') stay out of the studio: no studio or visibility settings.
  const trainOnly = forTrain || !!copyOf
  const backTo = params.get('back')
  const doneHref = (id: string) => (backTo ? backOf(backTo) : itemHref(id))

  const set = (patch: Partial<AddContentForm>) => setForm((f) => ({ ...f, ...patch }))

  function runUnfurl(raw: string) {
    const url = normalizeLink(raw)
    if (!raw.trim()) {
      setUnfurlNote(null)
      return
    }
    if (!url) {
      setUnfurlNote('That doesn’t look like a web link. You can still add it as a note.')
      return
    }
    if (url === lastUnfurled.current) return
    lastUnfurled.current = url
    setUnfurlNote(null)
    unfurl.mutate(url, {
      onSuccess: (res) => {
        if (lastUnfurled.current !== url) return
        setPreview(res)
        setForm((f) => prefillFromUnfurl(f, res))
        setErrors((e) => ({ ...e, link: undefined, title: undefined }))
      },
      onError: () => {
        if (lastUnfurled.current !== url) return
        setPreview(null)
        setUnfurlNote('We couldn’t peek at that link. Add a title yourself and it will still work.')
      },
    })
  }

  // A pasted link is looked up straight away; a typed one when the field loses focus.
  const pasted = useRef(false)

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

  const showDuration = form.type === 'drill' || !!form.duration
  const linkOptional = !NEEDS_LINK.includes(form.type)
  const previewDur = humanDuration(preview?.durationSec ?? null)

  return (
    <Screen
      name="library-add"
      title={copyOf ? 'Edit' : editing ? 'Edit what you shared' : forTrain ? 'Add a drill' : 'Add to your studio'}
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
        <div className="type-grid" role="radiogroup" aria-label="What is it?">
          {(forTrain ? TRAIN_TYPES : copyOf ? [copyOf.type] : ItemType.options).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              className="type-btn"
              aria-checked={form.type === t}
              onClick={() => set({ type: t, touched: { ...form.touched, type: true } })}
            >
              <Icon name={t} size={22} />
              {TYPE_LABEL[t]}
            </button>
          ))}
        </div>

        <div className="field">
          <label htmlFor={ids.link} className="label">Link{linkOptional ? ' (optional)' : ''}</label>
          <input
            id={ids.link}
            className="input"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="youtube.com/watch?v=…"
            value={form.link}
            aria-invalid={!!errors.link}
            aria-describedby={`${ids.link}-msg`}
            onPaste={() => { pasted.current = true }}
            onChange={(e) => {
              const link = e.target.value
              // A different link: the old preview no longer applies.
              if (normalizeLink(link) !== lastUnfurled.current) setPreview(null)
              set({ link, provider: undefined, thumb: undefined })
              if (errors.link) setErrors((er) => ({ ...er, link: undefined }))
              if (pasted.current) {
                pasted.current = false
                runUnfurl(link)
              }
            }}
            onBlur={() => runUnfurl(form.link)}
          />
          <span id={`${ids.link}-msg`} className={errors.link ? 'field-error' : 'muted content-hint'} aria-live="polite">
            {errors.link ?? (unfurl.isPending ? 'Looking at that link…' : unfurlNote ?? '')}
          </span>
        </div>

        {preview && (
          <div className="unfurl-card" data-testid="unfurl-preview">
            {preview.thumb
              ? <img className="unfurl-thumb" src={preview.thumb} alt="" referrerPolicy="no-referrer" />
              : <span className="unfurl-thumb" aria-hidden="true">Preview</span>}
            <span className="stack" style={{ gap: 0 }}>
              <b style={{ fontSize: 15 }}>{preview.title || 'Untitled link'}</b>
              <span className="muted" style={{ fontSize: 13 }}>{[TYPE_LABEL[preview.type], previewDur].filter(Boolean).join(' · ')}</span>
            </span>
          </div>
        )}

        <div className="field">
          <label htmlFor={ids.title} className="label">Title</label>
          <input
            id={ids.title}
            className="input"
            value={form.title}
            maxLength={100}
            aria-invalid={!!errors.title}
            aria-describedby={errors.title ? `${ids.title}-err` : undefined}
            onChange={(e) => set({ title: e.target.value, touched: { ...form.touched, title: true } })}
          />
          {errors.title && <span id={`${ids.title}-err`} className="field-error">{errors.title}</span>}
        </div>

        <div className="field">
          <label htmlFor={ids.text} className="label">{form.type === 'note' ? 'Your note' : form.type === 'drill' ? 'How to do it' : 'Say something about it'}</label>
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

        {showDuration && (
          <div className="field">
            <label htmlFor={ids.dur} className="label">Length in minutes{form.type === 'drill' ? '' : ' (optional)'}</label>
            <input
              id={ids.dur}
              className="input"
              inputMode="decimal"
              value={form.duration}
              aria-invalid={!!errors.duration}
              aria-describedby={errors.duration ? `${ids.dur}-err` : undefined}
              onChange={(e) => set({ duration: e.target.value, touched: { ...form.touched, duration: true } })}
            />
            {errors.duration && <span id={`${ids.dur}-err`} className="field-error">{errors.duration}</span>}
          </div>
        )}

        <div className="field">
          <label htmlFor={ids.tag} className="label">Tags ({form.tags.length}/{MAX_TAGS})</label>
          {form.tags.length > 0 && (
            <ul className="tag-list" aria-label="Chosen tags" data-testid="tag-chips">
              {form.tags.map((t) => (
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
              aria-describedby={`${ids.tag}-msg`}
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
          <span id={`${ids.tag}-msg`} className={tagError || errors.tags ? 'field-error' : 'muted content-hint'}>
            {tagError ?? errors.tags ?? 'Like #anchor or #musicality. Press Enter after each.'}
          </span>
        </div>

        {!trainOnly && (<>
        <div className="add-switch-row">
          <span className="stack" style={{ gap: 0 }} id={`${ids.vis}-studio`}>
            <b style={{ fontSize: 15 }}>Show it in my studio</b>
            <span className="muted" style={{ fontSize: 13 }}>Friends see it in your room</span>
          </span>
          <button
            type="button"
            role="switch"
            className="add-switch"
            aria-checked={form.inStudio}
            aria-labelledby={`${ids.vis}-studio`}
            onClick={() => set({ inStudio: !form.inStudio })}
          />
        </div>

        <fieldset className="studio-fieldset">
          <legend className="label">Who can see it</legend>
          <div className="row" role="radiogroup" aria-label="Who can see it" style={{ gap: 8 }}>
            {(['friends', 'public'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                className="chip grow"
                aria-checked={form.visibility === v}
                onClick={() => set({ visibility: v })}
              >
                {v === 'friends' ? 'My friends' : 'Anyone with the link'}
              </button>
            ))}
          </div>
        </fieldset>
        </>)}

        <button type="submit" className="btn btn-primary btn-block" disabled={save.isPending || toLibrary.isPending || unLibrary.isPending}>
          {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Add it'}
        </button>
      </form>
    </Screen>
  )
}
