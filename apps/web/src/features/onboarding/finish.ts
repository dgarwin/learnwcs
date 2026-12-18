// The save step's work (S5), once the player is signed in: claim a handle,
// write the profile, put their one shared thing in the studio, and make the
// friendship with whoever brought them in (and add the event they scanned).
// It can run again after a failure: each part is idempotent.
import { Handle, type AddFriendRes, type ItemDoc, type PublicProfile, type StarterRes } from '@8bit/shared'
import { DataError, type DataClient, type ItemInput } from '../../data/client.ts'
import type { Draft, StarterShare } from './draft.ts'

const MAX_HANDLE = 20

/** A handle from a name: "Sam O'Neil" → "sam_oneil". Always valid, 3–20 long. */
export function handleBase(name: string): string {
  const folded = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, MAX_HANDLE - 5)
    .replace(/_+$/, '')
  const base = folded.length >= 3 ? folded : `${folded || 'dancer'}${folded ? '_wcs' : ''}`
  return base.slice(0, MAX_HANDLE - 5)
}

/** Handles to try, in order: the name itself, then with a short number. */
export function handleCandidates(name: string, count = 6, random: () => number = Math.random): string[] {
  const base = handleBase(name)
  const out = [base]
  for (let tries = 0; out.length < count && tries < count * 4; tries++) {
    let n = Math.floor(10 + random() * (out.length < 3 ? 90 : 9990))
    // A repeat (or a fixed random source in tests) moves on to the next number.
    while (out.includes(`${base}_${n}`)) n++
    out.push(`${base}_${n}`)
  }
  return out.filter((h) => Handle.safeParse(h).success)
}

/** The item for the starter share, using the unfurl when it worked. */
export async function starterItem(client: DataClient, share: StarterShare): Promise<ItemInput | null> {
  const base = { tags: [], inStudio: true, visibility: 'friends' as const }
  if (share.type === 'note') {
    const text = share.text?.trim()
    if (!text) return null
    const title = text.length > 40 ? `${text.slice(0, 39).trimEnd()}…` : text
    return { ...base, type: 'note', title, text }
  }
  const url = share.url?.trim()
  if (!url) return null
  const fallback: ItemInput = { ...base, type: share.type, url, title: `My ${share.type}` }
  try {
    const u = await client.unfurl(url)
    const item: ItemInput = {
      ...base,
      type: share.type,
      url: u.url,
      provider: u.provider,
      title: (u.title || fallback.title).slice(0, 100),
    }
    if (u.thumb) item.thumb = u.thumb
    if (u.durationSec) item.durationSec = u.durationSec
    return item
  } catch {
    // The link still goes in the studio; the content view links out to it.
    return fallback
  }
}

export interface FinishResult {
  handle: string
  /** The friend made, when someone's link brought them in. */
  friend?: PublicProfile
  friendCreated?: boolean
  eventId?: string
  item?: Pick<ItemDoc, 'type' | 'title'> & { id: string }
  /** The starter drills and circuits (POST /me/starter), when they were added. */
  starter?: StarterRes
  /** The account already had a dancer from before: it was left as it was, and nothing was saved. */
  returning?: boolean
}

export interface FinishOptions {
  random?: () => number
}

/** Saves the dancer. Needs a signed-in user (anonymous is fine for the api and the rules). */
export async function finishOnboarding(client: DataClient, draft: Draft, opts: FinishOptions = {}): Promise<FinishResult> {
  const name = draft.name?.trim() || 'Dancer'
  const existing = await client.me()
  // Signed in to an account that already has a dancer (a returning player, or
  // the wrong account): keep it exactly as it is. Overwriting it would merge
  // two people into one. Only a dancer this sign-up made (a re-run after a
  // failure) is saved again.
  if (existing && existing.handle !== draft.savedHandle) return { handle: existing.handle, returning: true }
  let handle = existing?.handle
  if (!handle) {
    let lastErr: unknown
    for (const h of handleCandidates(name, 6, opts.random)) {
      try {
        handle = (await client.claimHandle(h)).handle
        break
      } catch (e) {
        lastErr = e
        if (!(e instanceof DataError && e.code === 'conflict')) throw e
      }
    }
    if (!handle) throw lastErr ?? new DataError('conflict', 'no free handle')
  }

  await client.saveMe({
    handle,
    displayName: name.slice(0, 40),
    role: draft.role,
    sprite: draft.sprite,
    catchphrase: draft.catchphrase.slice(0, 40),
    studio: { room: draft.room },
    move: draft.move ?? 'floss',
    ...(draft.focus ? { focus: draft.focus } : {}),
    ...(draft.level ? { level: draft.level } : {}),
  })
  const out: FinishResult = { handle }

  // Said yes to learning West Coast Swing: the starter drills and circuits go
  // into the new library, once (the api adds nothing on a re-run). A nicety:
  // the dancer is saved either way.
  if (draft.learn || (draft.level && draft.level !== 'social')) {
    try {
      out.starter = await client.addStarter(draft.level)
    } catch {
      // Offline or an older server: the player can still find them in Coach Wren's studio.
    }
  }

  // One shared thing, once: a re-run after a failure doesn't add it twice.
  if (draft.share && !existing) {
    const input = await starterItem(client, draft.share)
    if (input) {
      const saved = await client.saveItem(input)
      out.item = { id: saved.id, type: saved.type, title: saved.title }
    }
  }

  // Tom, everyone's first friend, so no one starts alone. A nicety: the dancer is saved either way.
  try {
    await client.addFirstFriend()
  } catch {
    // Offline or an older server: they can still add friends the usual ways.
  }

  if (draft.from && draft.from !== handle) {
    try {
      const res: AddFriendRes = await client.addFriend({ handle: draft.from, via: draft.via ?? 'link' })
      out.friend = res.friend
      out.friendCreated = res.created
    } catch (e) {
      // Their link may be old (not_found), or blocked: still a dancer, just no friend yet.
      if (!(e instanceof DataError) || !['not_found', 'bad_request', 'forbidden'].includes(e.code)) throw e
    }
  }

  if (draft.event) {
    try {
      out.eventId = (await client.addPlace(draft.event)).eventId
    } catch (e) {
      if (!(e instanceof DataError) || !['not_found', 'bad_request'].includes(e.code)) throw e
    }
  }
  return out
}

/** Where to go once the dancer is saved: the inviter's studio tour, the scanned event, or a starter studio. */
export function afterSave(d: { from?: string; event?: string }): string {
  if (d.from) return `/start/visit?from=${encodeURIComponent(d.from)}`
  if (d.event) return `/e/code/${encodeURIComponent(d.event)}`
  return '/start/visit'
}
