// Lookups more than one route needs.
import type { Firestore } from 'firebase-admin/firestore'
import { Handle } from '@8bit/shared'
import type { PublicProfile, UserDoc } from '@8bit/shared'
import { HttpError } from '../errors.ts'

/** The uid that owns a handle, or undefined. Malformed handles own nothing. */
export async function uidOfHandle(db: Firestore, handle: string): Promise<string | undefined> {
  if (!Handle.safeParse(handle).success) return undefined
  const snap = await db.doc(`handles/${handle}`).get()
  const uid = snap.exists ? (snap.get('uid') as unknown) : undefined
  return typeof uid === 'string' ? uid : undefined
}

/** Only the fields anyone may see, plus how many public drills they have. */
export async function publicProfile(db: Firestore, uid: string): Promise<PublicProfile> {
  const snap = await db.doc(`users/${uid}`).get()
  if (!snap.exists) throw new HttpError('not_found', 'that dancer has not made a profile yet')
  const u = snap.data() as UserDoc
  const counts = { drill: 0 }
  const items = await db
    .collection('items')
    .where('owner.kind', '==', 'user')
    .where('owner.id', '==', uid)
    .where('visibility', '==', 'public')
    .select('type')
    .get()
  // Videos, songs and notes saved before they were removed don't count: they no longer show.
  for (const d of items.docs) if (d.get('type') === 'drill') counts.drill++
  return {
    uid,
    handle: u.handle,
    displayName: u.displayName,
    role: u.role,
    sprite: {
      skin: u.sprite.skin, hair: u.sprite.hair, hairLong: u.sprite.hairLong,
      top: u.sprite.top, bottom: u.sprite.bottom, shoes: u.sprite.shoes,
      ...(u.sprite.crop ? { crop: true } : {}),
      ...(u.sprite.bald ? { bald: true } : {}),
    },
    catchphrase: u.catchphrase,
    studio: { room: u.studio.room },
    homeScene: u.homeScene,
    ...(u.move ? { move: u.move } : {}),
    ...(u.links?.length ? { links: u.links } : {}),
    counts,
  }
}

/** Firestore's ALREADY_EXISTS, from create() on a document that is there. */
export function alreadyExists(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code
  return code === 6 || code === 'already-exists' || code === 'ALREADY_EXISTS'
}
