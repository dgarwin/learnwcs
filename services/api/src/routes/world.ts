// GET /world: the roads between the people in your world (S10). The rules hide
// other people's friendships from clients, so the api answers with the
// friendships whose ends are both you or your friends. Anyone you blocked, or
// who blocked you, is left out.
import { Hono } from 'hono'
import type { WorldEdgesRes } from '@8bit/shared'
import type { Env } from '../http.ts'

const IN_LIMIT = 30

export const worldRoutes = new Hono<Env>().get('/world', async (c) => {
  const uid = c.get('uid')
  const { db } = c.var.deps
  const fs = db.collection('friendships')
  const [as, bs, myBlocks] = await Promise.all([
    fs.where('a', '==', uid).get(),
    fs.where('b', '==', uid).get(),
    db.collection(`users/${uid}/blocks`).select().get(),
  ])
  const blocked = new Set(myBlocks.docs.map((d) => d.id))
  const friends = [...new Set([...as.docs.map((d) => d.get('b') as string), ...bs.docs.map((d) => d.get('a') as string)])]
  // Who among my friends has blocked me (users/{friend}/blocks/{me}).
  if (friends.length) {
    const refs = friends.map((f) => db.doc(`users/${f}/blocks/${uid}`))
    for (const snap of await db.getAll(...refs)) if (snap.exists) blocked.add(snap.ref.parent.parent!.id)
  }
  const members = new Set([uid, ...friends.filter((f) => !blocked.has(f))])
  // Friendship ids are the sorted pair, so every friendship among the members
  // has its `a` in the set: query by `a`, 30 at a time, and keep those whose `b` is too.
  const list = [...members].sort()
  const chunks: string[][] = []
  for (let i = 0; i < list.length; i += IN_LIMIT) chunks.push(list.slice(i, i + IN_LIMIT))
  const snaps = await Promise.all(chunks.map((ch) => fs.where('a', 'in', ch).select('a', 'b').get()))
  const seen = new Set<string>()
  const edges: WorldEdgesRes['edges'] = []
  for (const snap of snaps) {
    for (const d of snap.docs) {
      const a = d.get('a') as string
      const b = d.get('b') as string
      if (!members.has(a) || !members.has(b) || seen.has(d.id)) continue
      seen.add(d.id)
      edges.push({ from: a, to: b })
    }
  }
  edges.sort((x, y) => x.from.localeCompare(y.from) || x.to.localeCompare(y.to))
  return c.json({ edges } satisfies WorldEdgesRes)
})

