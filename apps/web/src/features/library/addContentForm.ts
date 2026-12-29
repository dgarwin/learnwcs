// The add-a-drill form (S20) as pure data: its state, tag chips and
// validation against the shared ItemDoc schema. AddContent.tsx is the view
// over it; test/studio-add-content.test.ts covers it. Every item is a drill,
// and a drill can have a video: a YouTube or Instagram link (media/video.ts), or none.
import { isPublicItem, itemPublicity } from '../content/publicity.ts'
import { ItemDoc } from '@8bit/shared'
import type { WithId } from '@8bit/shared'
import type { ItemInput } from '../../data/client.ts'
import { parseVideo } from '../../media/video.ts'
import { parseSong } from '../../media/spotify.ts'

export const MAX_TAGS = 10
export const MAX_TAG_LEN = 24
export const MAX_TITLE = 100
export const MAX_TEXT = 2000
export const MAX_OBJECTIVE = 300
/** A drill's length, in seconds: long enough to try, short enough for a session. */
export const DRILL_MIN_SEC = 5
export const DRILL_MAX_SEC = 3600

export interface AddContentForm {
  /** The drill's video, as pasted. */
  video: string
  title: string
  /** What it's for. */
  objective: string
  /** How to do it. */
  text: string
  /** A Spotify link to practice it to, as pasted. */
  song: string
  /** Minutes, as typed. */
  duration: string
  tags: string[]
  /** Make public: anyone sees it (and it's on your studio's shelf); otherwise only you. */
  isPublic: boolean
  /** In Discover too (only when public). Off unless you turn it on. */
  discover: boolean
}

export type FormField = 'video' | 'song' | 'title' | 'objective' | 'text' | 'duration' | 'tags'
export type FormErrors = Partial<Record<FormField, string>>

export const emptyForm = (): AddContentForm => ({ video: '', title: '', objective: '', text: '', song: '', duration: '', tags: [], isPublic: false, discover: false })

/** A length typed in minutes: a whole number or up to two decimals ("1", "1.5", ".25"). */
const MINUTES = /^(\d+(\.\d{1,2})?|\.\d{1,2})$/

/** Seconds as the minutes the form shows: 90 → "1.5", 212 → "3.53". */
export const minutesText = (sec: number) => String(Math.round((sec / 60) * 100) / 100)

/** The form for editing a drill (/library/add?edit=<id>). */
export function formFromItem(item: WithId<ItemDoc> | ItemDoc): AddContentForm {
  return {
    video: item.url ?? '',
    title: item.title,
    objective: item.objective ?? '',
    text: item.text ?? '',
    song: item.song ?? '',
    duration: item.durationSec === undefined ? '' : minutesText(item.durationSec),
    tags: [...item.tags],
    isPublic: isPublicItem(item),
    discover: isPublicItem(item) && item.discover === true,
  }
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

/** The drill the client saves, from the form (not yet validated). */
export function toItemInput(form: AddContentForm): ItemInput {
  const text = form.text.trim()
  const objective = form.objective.trim()
  const dur = form.duration.trim()
  const { visibility, inStudio } = itemPublicity(form.isPublic)
  const input: ItemInput = { type: 'drill', title: form.title.trim(), tags: form.tags, visibility, inStudio }
  if (form.isPublic && form.discover) input.discover = true
  // Saved as the tidy link (no tracking bits), with where it's from.
  const video = parseVideo(form.video)
  if (video) {
    input.url = video.url
    input.provider = video.provider
  }
  if (objective) input.objective = objective
  if (text) input.text = text
  const song = parseSong(form.song)
  if (song) input.song = song.url
  if (dur && MINUTES.test(dur)) input.durationSec = Math.round(Number(dur) * 60)
  return input
}

const FIELD_OF: Record<string, FormField> = { song: 'song', url: 'video', provider: 'video', title: 'title', objective: 'objective', text: 'text', durationSec: 'duration', tags: 'tags' }

/**
 * Checks the form with the shared ItemDoc rules (the same ones Firestore's
 * rules enforce), plus what a drill needs: a name and a length. The link is optional, but it must be an https web link.
 */
export function validateForm(form: AddContentForm): { ok: true; input: ItemInput } | { ok: false; errors: FormErrors } {
  const errors: FormErrors = {}
  const input = toItemInput(form)

  if (form.video.trim() && !input.url) errors.video = 'That isn’t a web link. Paste the whole link, starting with https://'
  if (form.song.trim() && !input.song) errors.song = 'That isn’t a Spotify song, album or playlist link. In Spotify, tap Share, then Copy link.'
  if (!input.title) errors.title = 'Give it a name.'
  else if (input.title.length > MAX_TITLE) errors.title = `Keep the name under ${MAX_TITLE + 1} characters.`
  if ((input.objective?.length ?? 0) > MAX_OBJECTIVE) errors.objective = `Keep it under ${MAX_OBJECTIVE + 1} characters.`
  if ((input.text?.length ?? 0) > MAX_TEXT) errors.text = `Keep it under ${MAX_TEXT + 1} characters.`
  // No length: drills are counted, not timed. An old drill keeps the one it had.

  // The shared schema has the final word (lengths, tag rules).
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
