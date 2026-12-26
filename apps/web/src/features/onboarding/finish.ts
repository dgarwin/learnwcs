// The save step's work (S5), once the player is signed in: claim a handle,
// write the profile, put their one drill in the studio, and make the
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

/** The drill for the starter share (S4): on the mat in their studio, a minute long. */
export function starterItem(share: StarterShare): ItemInput | null {
  const title = share.title?.trim()
  if (!title) return null
  const text = share.text?.trim()
  return { type: 'drill', title: title.slice(0, 100), ...(text ? { text: text.slice(0, 2000) } : {}), durationSec: 60, tags: [], inStudio: true, visibility: 'public' }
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

  // The starter collections they picked (Pick drills to start), and their
  // drills, go into the new library, once (the api adds nothing on a
  // re-run). A draft from before that step has no pick: it gets what it
  // asked for then (a level, or all of them). Picking none adds nothing. A
  // nicety: the dancer is saved either way.
  const pick = draft.starter
  if (!pick || pick.length > 0) {
    try {
      out.starter = await client.addStarter(pick ? { collections: [...pick] } : draft.level ? { level: draft.level } : {})
    } catch {
      // Offline or an older server: the player can still find them in Coach Wren's studio.
    }
  }

  // One shared thing, once: a re-run after a failure doesn't add it twice.
  if (draft.share && !existing) {
    const input = starterItem(draft.share)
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

const SHARE_ID = /^[A-Za-z0-9_-]{1,80}$/

/** Where to go once the dancer is saved: the share link that brought them, the inviter's studio tour, the scanned event, or a starter studio. */
export function afterSave(d: { from?: string; event?: string; shared?: string }): string {
  if (d.shared && SHARE_ID.test(d.shared)) return `/shared/${encodeURIComponent(d.shared)}?save=1`
  if (d.from) return `/start/visit?from=${encodeURIComponent(d.from)}`
  if (d.event) return `/e/code/${encodeURIComponent(d.event)}`
  return '/start/visit'
}
