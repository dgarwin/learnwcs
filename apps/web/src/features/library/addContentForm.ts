// The add-content form (S20) as pure data: its state, the unfurl prefill, tag
// chips and validation against the shared ItemDoc schema. AddContent.tsx is
// the view over it; test/studio-add-content.test.ts covers it.
import { ItemDoc } from '@8bit/shared'
import type { ItemType, Provider, UnfurlResult, Visibility, WithId } from '@8bit/shared'
import type { ItemInput } from '../../data/client.ts'

export const MAX_TAGS = 10
export const MAX_TAG_LEN = 24
export const MAX_TITLE = 100
export const MAX_TEXT = 2000
/** A drill's length, in seconds: long enough to try, short enough for a session. */
export const DRILL_MIN_SEC = 5
export const DRILL_MAX_SEC = 3600

export interface AddContentForm {
  type: ItemType
  /** What the person typed in the link field. */
  link: string
  title: string
  provider?: Provider
  thumb?: string
  text: string
  /** Seconds, as typed (drills). */
  duration: string
  tags: string[]
  inStudio: boolean
  visibility: Visibility
  /** Which fields the person set by hand: the unfurl never overwrites those. */
  touched: { type: boolean; title: boolean; duration: boolean }
}

export type FormField = 'type' | 'link' | 'title' | 'text' | 'duration' | 'tags' | 'visibility'
export type FormErrors = Partial<Record<FormField, string>>

export const emptyForm = (): AddContentForm => ({
  type: 'video', link: '', title: '', text: '', duration: '', tags: [], inStudio: true, visibility: 'friends',
  touched: { type: false, title: false, duration: false },
})

/** A length typed in minutes: a whole number or up to two decimals ("1", "1.5", ".25"). */
const MINUTES = /^(\d+(\.\d{1,2})?|\.\d{1,2})$/

/** Seconds as the minutes the form shows: 90 → "1.5", 212 → "3.53". */
export const minutesText = (sec: number) => String(Math.round((sec / 60) * 100) / 100)

/** The form for editing an item I already shared (/library/add?edit=<id>). */
export function formFromItem(item: WithId<ItemDoc> | ItemDoc): AddContentForm {
  return {
    type: item.type,
    link: item.url ?? '',
    title: item.title,
    provider: item.provider,
    thumb: item.thumb,
    text: item.text ?? '',
    duration: item.durationSec === undefined ? '' : minutesText(item.durationSec),
    tags: [...item.tags],
    inStudio: item.inStudio,
    visibility: item.visibility,
    touched: { type: true, title: true, duration: item.durationSec !== undefined },
  }
}

/** Types that are a link to something (the link is required). */
export const NEEDS_LINK: readonly ItemType[] = ['video', 'song', 'playlist']

/**
 * Turns what was typed into a link: trims it and adds https:// when there is
 * no scheme ("youtube.com/watch?v=…" works). Null if it can't be a web link.
 */
export function normalizeLink(raw: string): string | null {
  const s = raw.trim()
  if (!s) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s.replace(/^\/+/, '')}`
  try {
    const u = new URL(withScheme)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (!u.hostname.includes('.')) return null
    return u.href
  } catch {
    return null
  }
}

/**
 * Fills the form from an unfurl result: the link, provider and thumbnail
 * always; the title, type and duration only where the person hasn't set them.
 */
export function prefillFromUnfurl(form: AddContentForm, res: UnfurlResult): AddContentForm {
  const next: AddContentForm = { ...form, link: res.url, provider: res.provider, thumb: res.thumb ?? undefined }
  const title = res.title.trim().slice(0, MAX_TITLE).trim()
  if (!form.touched.title && title) next.title = title
  if (!form.touched.type) next.type = res.type
  if (!form.touched.duration && res.durationSec !== null && res.durationSec > 0) next.duration = minutesText(res.durationSec)
  return next
}

/** "#Sugar Push " → "sugar-push". Empty if nothing usable is left. */
export function normalizeTag(raw: string): string {
  return raw.trim().replace(/^#+/, '').trim().toLowerCase().replace(/\s+/g, '-').slice(0, MAX_TAG_LEN).replace(/-+$/, '')
}

/** Adds a tag chip. Returns the new list, or an error to show. */
export function addTag(tags: readonly string[], raw: string): { tags: string[]; error?: string } {
  const t = normalizeTag(raw)
  if (!t) return { tags: [...tags] }
  if (tags.includes(t)) return { tags: [...tags] }
  if (tags.length >= MAX_TAGS) return { tags: [...tags], error: `Up to ${MAX_TAGS} tags.` }
  return { tags: [...tags, t] }
}

export const removeTag = (tags: readonly string[], t: string) => tags.filter((x) => x !== t)

/** The item fields the client sets, from the form (not yet validated). */
export function toItemInput(form: AddContentForm): ItemInput {
  const url = normalizeLink(form.link)
  const text = form.text.trim()
  const dur = form.duration.trim()
  const input: ItemInput = {
    type: form.type,
    title: form.title.trim(),
    tags: form.tags,
    inStudio: form.inStudio,
    visibility: form.visibility,
  }
  if (url) {
    input.url = url
    if (form.provider) input.provider = form.provider
    if (form.thumb) input.thumb = form.thumb
  }
  if (text) input.text = text
  if (dur && MINUTES.test(dur)) input.durationSec = Math.round(Number(dur) * 60)
  return input
}

const FIELD_OF: Record<string, FormField> = {
  type: 'type', url: 'link', provider: 'link', thumb: 'link', title: 'title', text: 'text', durationSec: 'duration',
  tags: 'tags', visibility: 'visibility',
}

/**
 * Checks the form with the shared ItemDoc rules (the same ones Firestore's
 * rules enforce), plus what each type needs: a link for videos, songs and
 * playlists, some words for a note, a length for a drill.
 */
export function validateForm(form: AddContentForm): { ok: true; input: ItemInput } | { ok: false; errors: FormErrors } {
  const errors: FormErrors = {}
  const input = toItemInput(form)

  if (form.link.trim() && !input.url) errors.link = 'That doesn’t look like a web link.'
  if (NEEDS_LINK.includes(form.type) && !form.link.trim()) errors.link = `Paste a link to the ${form.type}.`
  if (!input.title) errors.title = 'Give it a title.'
  else if (input.title.length > MAX_TITLE) errors.title = `Keep the title under ${MAX_TITLE + 1} characters.`
  if (form.type === 'note' && !input.text) errors.text = 'Write a few words for your note.'
  if ((input.text?.length ?? 0) > MAX_TEXT) errors.text = `Keep it under ${MAX_TEXT + 1} characters.`
  const dur = form.duration.trim()
  if (dur && !MINUTES.test(dur)) errors.duration = 'Use minutes, like 1 or 1.5.'
  else if (form.type === 'drill') {
    const n = input.durationSec ?? 0
    if (!dur) errors.duration = 'How long is the drill? In minutes, like 1 or 1.5.'
    else if (n < DRILL_MIN_SEC || n > DRILL_MAX_SEC) errors.duration = 'Between 0.1 and 60 minutes.'
  }

  // The shared schema has the final word (lengths, types, URL shape, tag rules).
  const parsed = ItemDoc.safeParse({ ...input, owner: { kind: 'user', id: 'me' }, createdAt: new Date(0).toISOString() })
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = FIELD_OF[String(issue.path[0])]
      if (!field || errors[field]) continue
      errors[field] = field === 'tags' ? `Up to ${MAX_TAGS} tags of ${MAX_TAG_LEN} letters or fewer.` : 'Please check this.'
    }
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, input }
}
