// Walks the whole Firestore database (every collection and subcollection,
// including documents that only hold subcollections) and finds coordinate
// fields. Used by social.emu.test.ts and e2e/social.spec.ts.
import { Timestamp, type DocumentReference, type Firestore } from 'firebase-admin/firestore'

/** Every document in the database, with its path, walking every collection and subcollection. */
export async function allDocs(db: Firestore): Promise<{ path: string; data: Record<string, unknown> }[]> {
  const out: { path: string; data: Record<string, unknown> }[] = []
  const walk = async (refs: DocumentReference[]) => {
    for (const ref of refs) {
      const snap = await ref.get()
      if (snap.exists) out.push({ path: ref.path, data: snap.data()! })
      for (const sub of await ref.listCollections()) await walk(await sub.listDocuments())
    }
  }
  for (const col of await db.listCollections()) await walk(await col.listDocuments())
  return out
}

/** Paths of every field called lat or lng (at any depth). An event's venue (events/{id}.geo) is public by contract. */
export function coordinateFields(docs: { path: string; data: Record<string, unknown> }[]): string[] {
  const found: string[] = []
  const visit = (v: unknown, at: string) => {
    if (v instanceof Timestamp || v === null || typeof v !== 'object') return
    for (const [k, x] of Object.entries(v)) {
      const p = `${at}.${k}`
      if (/^(lat|lng|latitude|longitude)$/i.test(k) && !/^events\/[^/]+\.geo\.(lat|lng)$/.test(p)) found.push(p)
      visit(x, p)
    }
  }
  for (const d of docs) visit(d.data, d.path)
  return found
}
