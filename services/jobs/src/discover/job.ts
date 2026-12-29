// Discover's Top drills: once a day, how many people (other than its owner)
// have each public drill in their library, and the TOP_DRILLS most copied go
// to discover/top. The house coach's starter drills don't count: every new
// dancer gets them. One pass over every library: fine for now; past a few
// hundred thousand entries this wants a running count instead.
import { FieldPath, type Firestore } from 'firebase-admin/firestore'
import { STARTER_OWNER, TOP_DRILLS, type DiscoverTopDoc, type ItemDoc } from '@8bit/shared'

/** A library entry: whose library, and what's in it. */
export interface Saved { uid: string; kind: string; id: string }

/** The most copied of these drills, most first (ties: the id). Only drills real dancers put in Discover; the owner's own copy doesn't count. */
export function topDrills(saved: Iterable<Saved>, items: ReadonlyMap<string, Pick<ItemDoc, 'owner' | 'visibility' | 'type' | 'discover'>>): DiscoverTopDoc['drills'] {
  const savers = new Map<string, Set<string>>()
  for (const s of saved) {
    if (s.kind !== 'item') continue
    let set = savers.get(s.id)
    if (!set) savers.set(s.id, (set = new Set()))
    set.add(s.uid)
  }
  const out: DiscoverTopDoc['drills'] = []
  for (const [id, set] of savers) {
    const it = items.get(id)
    // Only drills their owners put in Discover.
    if (!it || it.type !== 'drill' || it.visibility !== 'public' || it.discover !== true || it.owner.id === STARTER_OWNER) continue
    const copies = set.size - (it.owner.kind === 'user' && set.has(it.owner.id) ? 1 : 0)
    if (copies > 0) out.push({ id, copies })
  }
  return out.sort((a, b) => b.copies - a.copies || (a.id < b.id ? -1 : 1)).slice(0, TOP_DRILLS)
}

/** Counts and writes discover/top. */
export async function countTop(db: Firestore, now: Date): Promise<{ entries: number; top: number }> {
  const snap = await db.collectionGroup('library').select('kind', 'id').get()
  const saved: Saved[] = []
  for (const d of snap.docs) {
    const uid = d.ref.parent.parent?.id
    if (uid) saved.push({ uid, kind: String(d.get('kind')), id: String(d.get('id') ?? d.id) })
  }
  // Only the drills that could make the list are read: the most saved, a few times over.
  const counts = new Map<string, number>()
  for (const s of saved) if (s.kind === 'item') counts.set(s.id, (counts.get(s.id) ?? 0) + 1)
  const ids = [...counts].sort((a, b) => b[1] - a[1]).slice(0, TOP_DRILLS * 5).map(([id]) => id)
  const items = new Map<string, ItemDoc>()
  for (let i = 0; i < ids.length; i += 100) {
    const refs = ids.slice(i, i + 100).map((id) => db.collection('items').doc(id))
    if (refs.length === 0) continue
    for (const d of await db.getAll(...refs, { fieldMask: [new FieldPath('owner'), 'visibility', 'type', 'discover'] })) {
      if (d.exists) items.set(d.id, d.data() as ItemDoc)
    }
  }
  const top: DiscoverTopDoc = { at: now.toISOString(), drills: topDrills(saved, items) }
  await db.doc('discover/top').set(top)
  return { entries: saved.length, top: top.drills.length }
}

/**
 * Public drills and collections carry their owner's display name (only
 * friends can read profiles). This keeps it right: added where it's missing
 * (made public before names were kept), and changed after a rename.
 */
export async function fillOwnerNames(db: Firestore): Promise<{ named: number }> {
  const names = new Map<string, string | null>()
  const nameOf = async (uid: string) => {
    if (!names.has(uid)) {
      const u = await db.collection('users').doc(uid).get()
      names.set(uid, u.exists ? String(u.get('displayName') ?? '') || null : null)
    }
    return names.get(uid) ?? null
  }
  let named = 0
  for (const col of ['items', 'circuits'] as const) {
    const snap = await db.collection(col).where('visibility', '==', 'public').select('owner', 'ownerName').get()
    for (const d of snap.docs) {
      const owner = d.get('owner') as { kind?: string; id?: string } | undefined
      if (owner?.kind !== 'user' || !owner.id || owner.id === STARTER_OWNER) continue
      const name = await nameOf(owner.id)
      if (name && d.get('ownerName') !== name) {
        await d.ref.update({ ownerName: name })
        named++
      }
    }
  }
  return { named }
}
