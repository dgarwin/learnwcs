// Turns the SEED world into Firestore document paths. Each collection's keys
// are "<parentId>/<docId>" (or just "<docId>"), filled into the placeholders
// of COLLECTIONS[name].path in order.
import { COLLECTIONS, SEED } from '@8bit/shared'

export type CollectionName = keyof typeof COLLECTIONS

export interface SeedDoc {
  collection: CollectionName
  path: string
  data: Record<string, unknown>
}

/** "users/{uid}/private/settings" + "u_me" → "users/u_me/private/settings" */
export function docPath(template: string, key: string): string {
  const parts = key.split('/')
  const holes = template.match(/\{[^}]+\}/g) ?? []
  if (holes.length !== parts.length) throw new Error(`key "${key}" does not fit "${template}"`)
  let i = 0
  return template.replace(/\{[^}]+\}/g, () => parts[i++])
}

export function seedDocs(seed: typeof SEED = SEED): SeedDoc[] {
  const out: SeedDoc[] = []
  for (const name of Object.keys(COLLECTIONS) as CollectionName[]) {
    const docs = seed[name] as Record<string, Record<string, unknown>>
    for (const [key, data] of Object.entries(docs)) {
      out.push({ collection: name, path: docPath(COLLECTIONS[name].path, key), data })
    }
  }
  return out
}
