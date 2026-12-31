// The tools an AI assistant gets through /mcp, acting as one dancer (the
// key's owner). They read and write Firestore with the admin SDK, so every
// tool checks here what the rules check for the app: your own drills and
// collections to change, public ones (or ones in your library) to read.
import type { Firestore } from 'firebase-admin/firestore'
import { z } from 'zod'
import {
  CircuitDoc, ItemDoc, LibraryDoc, SessionDoc, STARTER_OWNER, scoring, srs,
} from '@8bit/shared'
import type { AssessmentDoc, DiscoverTopDoc, DrillNotesDoc, StatsDoc, UserDoc } from '@8bit/shared'
import { inDiscover } from '@8bit/shared'

export interface ToolCtx {
  db: Firestore
  uid: string
  now: () => Date
}

/** A mistake the assistant can fix (bad id, not yours): told to it, not logged as a failure. */
export class ToolError extends Error {}

type Json = Record<string, unknown>
interface Tool {
  name: string
  title: string
  description: string
  inputSchema: Json
  /** Read-only tools say so, so assistants can call them without asking. */
  readOnly: boolean
  args: z.ZodType
  run: (ctx: ToolCtx, args: never) => Promise<unknown>
}

// ---------- helpers ----------

type Drill = z.infer<typeof ItemDoc> & { id: string }
type Collection = z.infer<typeof CircuitDoc> & { id: string }

const minutes = (sec: number | undefined) => (sec === undefined ? undefined : Math.round((sec / 60) * 10) / 10)

async function getDrill(ctx: ToolCtx, id: string): Promise<Drill | null> {
  const snap = await ctx.db.doc(`items/${id}`).get()
  if (!snap.exists) return null
  const it = snap.data() as z.infer<typeof ItemDoc>
  return it.type === 'drill' ? { ...it, id } : null
}

async function getCollection(ctx: ToolCtx, id: string): Promise<Collection | null> {
  const snap = await ctx.db.doc(`circuits/${id}`).get()
  return snap.exists ? { ...(snap.data() as z.infer<typeof CircuitDoc>), id } : null
}

const mine = (ctx: ToolCtx, x: { owner: { kind: string; id: string } }) => x.owner.kind === 'user' && x.owner.id === ctx.uid

async function inLibrary(ctx: ToolCtx, id: string) {
  return (await ctx.db.doc(`users/${ctx.uid}/library/${id}`).get()).exists
}

/** Yours, public, or saved in your library: what the app would let you open. */
async function canRead(ctx: ToolCtx, x: { id: string; owner: { kind: string; id: string }; visibility?: string }) {
  return mine(ctx, x) || x.visibility === 'public' || (await inLibrary(ctx, x.id))
}

async function readableDrill(ctx: ToolCtx, id: string): Promise<Drill> {
  const d = await getDrill(ctx, id)
  if (!d || !(await canRead(ctx, d))) throw new ToolError(`no drill "${id}" you can see (get_library lists yours)`)
  return d
}

async function readableCollection(ctx: ToolCtx, id: string): Promise<Collection> {
  const c = await getCollection(ctx, id)
  if (!c || !(await canRead(ctx, c))) throw new ToolError(`no collection "${id}" you can see (get_library lists yours)`)
  return c
}

const drillOut = (ctx: ToolCtx, d: Drill) => ({
  id: d.id,
  title: d.title,
  ...(d.objective ? { objective: d.objective } : {}),
  ...(d.text ? { instructions: d.text } : {}),
  ...(d.url ? { link: d.url } : {}),
  ...(d.song ? { song: d.song } : {}),
  ...(d.durationSec !== undefined ? { minutes: minutes(d.durationSec) } : {}),
  tags: d.tags,
  owner: mine(ctx, d) ? 'you' : d.ownerName ?? (d.owner.id === STARTER_OWNER ? 'Coach Wren' : 'another dancer'),
  visibility: d.visibility ?? 'private',
  in_discover: d.discover === true,
})

async function titles(ctx: ToolCtx, ids: readonly string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(ids)]
  if (uniq.length === 0) return new Map()
  const snaps = await ctx.db.getAll(...uniq.map((id) => ctx.db.doc(`items/${id}`)))
  return new Map(snaps.filter((s) => s.exists).map((s) => [s.id, String(s.get('title'))]))
}

async function collectionOut(ctx: ToolCtx, c: Collection) {
  const t = await titles(ctx, c.steps.map((s) => s.itemId))
  return {
    id: c.id,
    name: c.name,
    owner: mine(ctx, c) ? 'you' : c.ownerName ?? (c.owner.id === STARTER_OWNER ? 'Coach Wren' : 'another dancer'),
    visibility: c.visibility ?? 'private',
    total_minutes: minutes(c.totalSec),
    drills: c.steps.map((s, i) => ({ step: i + 1, id: s.itemId, title: t.get(s.itemId) ?? '(gone)', minutes: minutes(s.seconds) })),
  }
}

/** "#Sugar Push " → "sugar-push", as the app tidies tags. */
const tidyTag = (raw: string) => raw.trim().replace(/^#+/, '').trim().toLowerCase().replace(/\s+/g, '-').slice(0, 24).replace(/-+$/, '')
const tidyTags = (tags: readonly string[] | undefined) => [...new Set((tags ?? []).map(tidyTag).filter(Boolean))].slice(0, 10)

async function displayName(ctx: ToolCtx): Promise<string | undefined> {
  const me = await ctx.db.doc(`users/${ctx.uid}`).get()
  return me.exists ? (me.data() as UserDoc).displayName : undefined
}

/** Parses a doc before it's written: the same shapes the app and the rules use. */
function valid<S extends z.ZodType>(schema: S, doc: unknown, what: string): z.infer<S> {
  const r = schema.safeParse(doc)
  if (!r.success) throw new ToolError(`that ${what} isn't valid: ${r.error.issues.map((i) => `${i.path.join('.') || what}: ${i.message}`).join('; ')}`)
  return r.data
}

const FELT = { easy: 'easy', 'just right': 'right', right: 'right', hard: 'hard' } as const

// ---------- the tools ----------

const NoArgs = z.object({}).strict()
const IdArg = z.object({ id: z.string().min(1).max(128) }).strict()

const drillFields = {
  title: { type: 'string', maxLength: 100, description: 'The drill\'s name.' },
  objective: { type: 'string', maxLength: 300, description: 'What it\'s for, in a line: what to aim for.' },
  instructions: { type: 'string', maxLength: 2000, description: 'How to do it.' },
  link: { type: 'string', description: 'A video or page about it (YouTube, Instagram, TikTok, Drive, any https link).' },
  tags: { type: 'array', items: { type: 'string' }, maxItems: 10, description: 'Tags such as "anchor", "footwork".' },
  minutes: { type: 'number', minimum: 0.5, maximum: 60, description: 'How long to practice it.' },
} as const

const DrillArgs = z.object({
  title: z.string().trim().min(1).max(100),
  objective: z.string().trim().max(300).optional(),
  instructions: z.string().trim().max(2000).optional(),
  link: z.string().trim().max(2000).optional(),
  tags: z.array(z.string().max(60)).max(20).optional(),
  minutes: z.number().min(0.5).max(60).optional(),
  public: z.boolean().optional(),
}).strict()

const EditArgs = DrillArgs.partial().extend({ id: z.string().min(1).max(128) }).strict()

const CollectionArgs = z.object({
  name: z.string().trim().min(1).max(60),
  drills: z.array(z.object({ id: z.string().min(1).max(128), minutes: z.number().min(0.5).max(60).optional() }).strict()).min(1).max(30),
}).strict()

const LogArgs = z.object({
  drills: z.array(z.object({ id: z.string().min(1).max(128), felt: z.enum(['easy', 'just right', 'right', 'hard']).optional() }).strict()).min(1).max(100),
  minutes: z.number().min(1).max(360),
  note: z.string().trim().max(140).optional(),
  started_at: z.string().datetime({ offset: true }).optional(),
  timezone: z.string().min(1).max(64).optional(),
}).strict()

const HistoryArgs = z.object({ days: z.number().int().min(1).max(365).optional() }).strict()
const SearchArgs = z.object({ query: z.string().max(100).optional(), kind: z.enum(['drills', 'collections', 'both']).optional() }).strict()
const SaveArgs = z.object({ id: z.string().min(1).max(128) }).strict()

/** Sets the link, or leaves it out (empty clears it). */
function linkField(link: string | undefined): { url?: string } {
  if (!link) return {}
  try {
    const u = new URL(link)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('not a web link')
    return { url: u.href }
  } catch {
    throw new ToolError(`"${link}" isn't a web link`)
  }
}

export const TOOLS: Tool[] = [
  {
    name: 'get_library',
    title: 'Get my library',
    description: 'Lists the drills and collections in your WCS Trainer library (yours and ones you saved): starred first, then newest. Use the ids with the other tools.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    readOnly: true,
    args: NoArgs,
    async run(ctx) {
      const snap = await ctx.db.collection(`users/${ctx.uid}/library`).orderBy('savedAt', 'desc').get()
      const entries = snap.docs.map((d) => ({ ...(d.data() as z.infer<typeof LibraryDoc>), id: d.id }))
      const drillIds = entries.filter((e) => e.kind === 'item').map((e) => e.id)
      const colIds = entries.filter((e) => e.kind === 'circuit').map((e) => e.id)
      const [ds, cs] = await Promise.all([
        drillIds.length ? ctx.db.getAll(...drillIds.map((id) => ctx.db.doc(`items/${id}`))) : [],
        colIds.length ? ctx.db.getAll(...colIds.map((id) => ctx.db.doc(`circuits/${id}`))) : [],
      ])
      // Starred first, as the app lists them.
      const starred = new Set(entries.filter((e) => e.starred).map((e) => e.id))
      const star = <T extends { id: string }>(xs: T[]) => [...xs.filter((x) => starred.has(x.id)), ...xs.filter((x) => !starred.has(x.id))]
        .map((x) => (starred.has(x.id) ? { ...x, starred: true } : x))
      const drills = star(ds.filter((s) => s.exists && s.get('type') === 'drill').map((s) => drillOut(ctx, { ...(s.data() as z.infer<typeof ItemDoc>), id: s.id })))
      const collections = star(await Promise.all(cs.filter((s) => s.exists).map((s) => collectionOut(ctx, { ...(s.data() as z.infer<typeof CircuitDoc>), id: s.id }))))
      return { drills, collections }
    },
  },
  {
    name: 'get_drill',
    title: 'Get a drill',
    description: 'One drill: its objective, instructions, link and tags, how it felt the times you rated it, and the notes you wrote about it.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'The drill\'s id.' } }, required: ['id'], additionalProperties: false },
    readOnly: true,
    args: IdArg,
    async run(ctx, { id }: z.infer<typeof IdArg>) {
      const d = await readableDrill(ctx, id)
      const [a, n] = await Promise.all([
        ctx.db.doc(`users/${ctx.uid}/assessments/${id}`).get(),
        ctx.db.doc(`users/${ctx.uid}/drillNotes/${id}`).get(),
      ])
      const rated = a.exists ? (a.data() as AssessmentDoc) : null
      const notes = n.exists ? (n.data() as DrillNotesDoc).notes : []
      return {
        ...drillOut(ctx, d),
        ...(notes.length ? { notes: notes.map((x) => ({ at: x.at, text: x.text })) } : {}),
        ...(rated ? { last_felt: rated.rating, last_rated: rated.at, ...(rated.due ? { next_due: rated.due } : {}), ratings: (rated.history ?? []).map((h) => ({ felt: h.rating, at: h.at })) } : {}),
      }
    },
  },
  {
    name: 'get_collection',
    title: 'Get a collection',
    description: 'One collection: its drills in order, with minutes for each.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'The collection\'s id.' } }, required: ['id'], additionalProperties: false },
    readOnly: true,
    args: IdArg,
    async run(ctx, { id }: z.infer<typeof IdArg>) {
      return collectionOut(ctx, await readableCollection(ctx, id))
    },
  },
  {
    name: 'get_practice_history',
    title: 'Get my practice history',
    description: 'Your practice sessions over the last N days (default 28): when, how long, which drills, and notes; plus how each drill last felt (easy, right or hard) and when it\'s next due, and your days practiced in the last 28 days.',
    inputSchema: { type: 'object', properties: { days: { type: 'integer', minimum: 1, maximum: 365, description: 'How many days back (default 28).' } }, additionalProperties: false },
    readOnly: true,
    args: HistoryArgs,
    async run(ctx, { days = 28 }: z.infer<typeof HistoryArgs>) {
      const since = new Date(ctx.now().getTime() - days * 86_400_000).toISOString()
      const [sessions, assessments, stats] = await Promise.all([
        ctx.db.collection(`users/${ctx.uid}/sessions`).where('startedAt', '>=', since).orderBy('startedAt', 'desc').limit(300).get(),
        ctx.db.collection(`users/${ctx.uid}/assessments`).get(),
        ctx.db.doc(`users/${ctx.uid}/public/stats`).get(),
      ])
      const ss = sessions.docs.map((d) => d.data() as z.infer<typeof SessionDoc>)
      const t = await titles(ctx, [...ss.flatMap((s) => s.items), ...assessments.docs.map((d) => d.id)])
      const st = stats.exists ? (stats.data() as StatsDoc) : null
      return {
        days_practiced_last_28: st?.days28 ?? 0,
        minutes_last_28: st?.minutes28 ?? 0,
        sessions: ss.map((s) => ({
          day: scoring.localDay(s.startedAt, s.tz),
          started_at: s.startedAt,
          minutes: minutes(s.seconds),
          ...(s.note ? { note: s.note } : {}),
          drills: s.items.map((id) => ({ id, title: t.get(id) ?? '(gone)' })),
        })),
        drill_ratings: assessments.docs.map((d) => {
          const a = d.data() as AssessmentDoc
          return { id: d.id, title: t.get(d.id) ?? '(gone)', last_felt: a.rating, last_rated: a.at, ...(a.due ? { next_due: a.due } : {}) }
        }).sort((a, b) => b.last_rated.localeCompare(a.last_rated)),
      }
    },
  },
  {
    name: 'add_drill',
    title: 'Add a drill',
    description: 'Makes a new drill in your library. It\'s private (only you) unless public is true (anyone with the link). It is never put in Discover from here.',
    inputSchema: {
      type: 'object',
      properties: { ...drillFields, public: { type: 'boolean', description: 'Anyone with the link can see it (default false).' } },
      required: ['title'],
      additionalProperties: false,
    },
    readOnly: false,
    args: DrillArgs,
    async run(ctx, a: z.infer<typeof DrillArgs>) {
      const pub = a.public === true
      const name = pub ? await displayName(ctx) : undefined
      const doc = valid(ItemDoc, {
        owner: { kind: 'user', id: ctx.uid }, type: 'drill', title: a.title,
        ...(a.objective ? { objective: a.objective } : {}),
        ...(a.instructions ? { text: a.instructions } : {}),
        ...linkField(a.link),
        ...(a.minutes !== undefined ? { durationSec: Math.round(a.minutes * 60) } : {}),
        tags: tidyTags(a.tags), inStudio: pub, visibility: pub ? 'public' : 'private',
        ...(name ? { ownerName: name } : {}),
        createdAt: ctx.now().toISOString(),
      }, 'drill')
      const ref = ctx.db.collection('items').doc()
      const entry: z.infer<typeof LibraryDoc> = { kind: 'item', id: ref.id, tags: [], savedAt: doc.createdAt }
      const batch = ctx.db.batch()
      batch.create(ref, doc)
      batch.set(ctx.db.doc(`users/${ctx.uid}/library/${ref.id}`), entry)
      await batch.commit()
      return { added: drillOut(ctx, { ...doc, id: ref.id }) }
    },
  },
  {
    name: 'update_drill',
    title: 'Edit a drill',
    description: 'Changes one of your own drills. Only the fields you give change; an empty string clears objective, instructions or link.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'The drill\'s id.' }, ...drillFields, public: { type: 'boolean', description: 'Anyone with the link can see it; false makes it private (and takes it out of Discover).' } },
      required: ['id'],
      additionalProperties: false,
    },
    readOnly: false,
    args: EditArgs,
    async run(ctx, a: z.infer<typeof EditArgs>) {
      const d = await getDrill(ctx, a.id)
      if (!d || !mine(ctx, d)) throw new ToolError(`no drill "${a.id}" of yours to edit`)
      const { id: _id, ...prev } = d
      const pub = a.public ?? prev.visibility === 'public'
      const next: Record<string, unknown> = { ...prev }
      if (a.title !== undefined) next.title = a.title
      for (const [field, key] of [['objective', 'objective'], ['instructions', 'text']] as const) {
        const v = a[field]
        if (v === undefined) continue
        if (v) next[key] = v
        else delete next[key]
      }
      if (a.link !== undefined) {
        delete next.url
        delete next.provider
        Object.assign(next, linkField(a.link))
      }
      if (a.tags !== undefined) next.tags = tidyTags(a.tags)
      if (a.minutes !== undefined) next.durationSec = Math.round(a.minutes * 60)
      next.visibility = pub ? 'public' : 'private'
      next.inStudio = pub
      if (!pub) {
        delete next.ownerName
        if (next.discover) next.discover = false
      } else {
        const name = await displayName(ctx)
        if (name) next.ownerName = name
      }
      const doc = valid(ItemDoc, next, 'drill')
      await ctx.db.doc(`items/${a.id}`).set(doc)
      return { updated: drillOut(ctx, { ...doc, id: a.id }) }
    },
  },
  {
    name: 'add_collection',
    title: 'Add a collection',
    description: 'Makes a new private collection in your library: drills to practice together, in order. Each drill must be one you can see (get_library); minutes default to the drill\'s own, else 2.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', maxLength: 60, description: 'The collection\'s name.' },
        drills: {
          type: 'array', minItems: 1, maxItems: 30, description: 'The drills, in order.',
          items: { type: 'object', properties: { id: { type: 'string' }, minutes: { type: 'number', minimum: 0.5, maximum: 60 } }, required: ['id'], additionalProperties: false },
        },
      },
      required: ['name', 'drills'],
      additionalProperties: false,
    },
    readOnly: false,
    args: CollectionArgs,
    async run(ctx, a: z.infer<typeof CollectionArgs>) {
      const steps = []
      for (const s of a.drills) {
        const d = await readableDrill(ctx, s.id)
        const sec = s.minutes !== undefined ? Math.round(s.minutes * 60) : (d.durationSec ?? 120)
        steps.push({ itemId: d.id, seconds: Math.min(3600, Math.max(10, sec)) })
      }
      const doc = valid(CircuitDoc, {
        owner: { kind: 'user', id: ctx.uid }, name: a.name, steps, published: false, visibility: 'private',
        totalSec: steps.reduce((n, s) => n + s.seconds, 0), createdAt: ctx.now().toISOString(),
      }, 'collection')
      const ref = ctx.db.collection('circuits').doc()
      const entry: z.infer<typeof LibraryDoc> = { kind: 'circuit', id: ref.id, tags: [], savedAt: doc.createdAt }
      const batch = ctx.db.batch()
      batch.create(ref, doc)
      batch.set(ctx.db.doc(`users/${ctx.uid}/library/${ref.id}`), entry)
      await batch.commit()
      return { added: await collectionOut(ctx, { ...doc, id: ref.id }) }
    },
  },
  {
    name: 'log_practice',
    title: 'Log a practice',
    description: 'Records a practice session: the drills done (with how each felt: easy, just right or hard, which schedules when it\'s due again), how many minutes, and a short note. It counts on your leaderboards like a practice in the app.',
    inputSchema: {
      type: 'object',
      properties: {
        drills: {
          type: 'array', minItems: 1, maxItems: 100, description: 'The drills practiced.',
          items: { type: 'object', properties: { id: { type: 'string' }, felt: { type: 'string', enum: ['easy', 'just right', 'hard'] } }, required: ['id'], additionalProperties: false },
        },
        minutes: { type: 'number', minimum: 1, maximum: 360, description: 'How long the practice was.' },
        note: { type: 'string', maxLength: 140, description: 'What you worked on, in your words.' },
        started_at: { type: 'string', format: 'date-time', description: 'When it started (ISO 8601). Default: minutes ago.' },
        timezone: { type: 'string', description: 'Your IANA time zone, e.g. "America/New_York", so it counts on the right day. Default UTC.' },
      },
      required: ['drills', 'minutes'],
      additionalProperties: false,
    },
    readOnly: false,
    args: LogArgs,
    async run(ctx, a: z.infer<typeof LogArgs>) {
      const tz = a.timezone ?? 'UTC'
      try {
        new Intl.DateTimeFormat('en', { timeZone: tz })
      } catch {
        throw new ToolError(`"${tz}" isn't a time zone (try one like "America/New_York")`)
      }
      const seconds = Math.round(a.minutes * 60)
      const now = ctx.now()
      const started = a.started_at ? new Date(a.started_at) : new Date(now.getTime() - seconds * 1000)
      if (started.getTime() > now.getTime() + 5 * 60_000) throw new ToolError('started_at is in the future')
      const drills = []
      for (const d of a.drills) drills.push(await readableDrill(ctx, d.id))
      const session = valid(SessionDoc, {
        startedAt: started.toISOString(), seconds, kind: 'log', items: [...new Set(drills.map((d) => d.id))], tz,
        ...(a.note ? { note: a.note } : {}),
      }, 'practice')
      const at = new Date(Math.min(now.getTime(), started.getTime() + seconds * 1000)).toISOString()
      const rated = a.drills.filter((d) => d.felt)
      const prev = rated.length ? await ctx.db.getAll(...rated.map((d) => ctx.db.doc(`users/${ctx.uid}/assessments/${d.id}`))) : []
      const batch = ctx.db.batch()
      batch.create(ctx.db.collection(`users/${ctx.uid}/sessions`).doc(), session)
      rated.forEach((d, i) => {
        const old = prev[i].exists ? (prev[i].data() as AssessmentDoc) : null
        batch.set(prev[i].ref, srs.withRating(old, { rating: FELT[d.felt!], at }))
      })
      await batch.commit()
      return {
        logged: { day: scoring.localDay(session.startedAt, tz), minutes: minutes(seconds), drills: drills.map((d) => d.title), rated: rated.length },
      }
    },
  },
  {
    name: 'search_discover',
    title: 'Search Discover',
    description: 'Searches the drills and collections other dancers put in Discover, by words in the name, objective or tags. Top drills (most saved) come first. Leave query empty to browse.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to look for, e.g. "anchor" or "#footwork".' },
        kind: { type: 'string', enum: ['drills', 'collections', 'both'], description: 'What to look for (default both).' },
      },
      additionalProperties: false,
    },
    readOnly: true,
    args: SearchArgs,
    async run(ctx, { query = '', kind = 'both' }: z.infer<typeof SearchArgs>) {
      const words = query.toLowerCase().replace(/#/g, ' ').split(/\s+/).filter(Boolean)
      const hit = (...texts: (string | undefined)[]) => {
        const all = texts.filter(Boolean).join(' ').toLowerCase()
        return words.every((w) => all.includes(w))
      }
      const others = (x: { owner: { id: string } }) => x.owner.id !== ctx.uid && x.owner.id !== STARTER_OWNER
      const out: { drills?: unknown[]; collections?: unknown[] } = {}
      if (kind !== 'collections') {
        const [snap, top] = await Promise.all([
          ctx.db.collection('items').where('visibility', '==', 'public').where('discover', '==', true).orderBy('createdAt', 'desc').limit(300).get(),
          ctx.db.doc('discover/top').get(),
        ])
        const copies = new Map(((top.exists ? (top.data() as DiscoverTopDoc).drills : []) ?? []).map((t) => [t.id, t.copies]))
        out.drills = snap.docs
          .map((d) => ({ ...(d.data() as z.infer<typeof ItemDoc>), id: d.id }))
          .filter((d) => inDiscover(d) && others(d) && hit(d.title, d.objective, d.text, d.tags.join(' ')))
          .sort((a, b) => (copies.get(b.id) ?? 0) - (copies.get(a.id) ?? 0))
          .slice(0, 30)
          .map((d) => ({ ...drillOut(ctx, d), ...(copies.has(d.id) ? { saved_by: copies.get(d.id) } : {}) }))
      }
      if (kind !== 'drills') {
        const snap = await ctx.db.collection('circuits').where('visibility', '==', 'public').where('discover', '==', true).orderBy('createdAt', 'desc').limit(150).get()
        const cs0 = snap.docs.map((d) => ({ ...(d.data() as z.infer<typeof CircuitDoc>), id: d.id })).filter((c) => others(c) && hit(c.name))
        // A collection is in Discover while at least one of its drills is.
        const stepIds = [...new Set(cs0.flatMap((c) => c.steps.map((s) => s.itemId)))]
        const stepDocs = stepIds.length ? await ctx.db.getAll(...stepIds.map((id) => ctx.db.doc(`items/${id}`))) : []
        const ready = new Set(stepDocs.filter((d) => d.exists && inDiscover(d.data() as z.infer<typeof ItemDoc>)).map((d) => d.id))
        const cs = cs0.filter((c) => c.steps.some((s) => ready.has(s.itemId)))
        out.collections = await Promise.all(cs.slice(0, 15).map((c) => collectionOut(ctx, c)))
      }
      return out
    },
  },
  {
    name: 'save_to_library',
    title: 'Save to my library',
    description: 'Saves a public drill or collection (from search_discover, or a friend\'s) to your library, ready to practice.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'The drill\'s or collection\'s id.' } }, required: ['id'], additionalProperties: false },
    readOnly: false,
    args: SaveArgs,
    async run(ctx, { id }: z.infer<typeof SaveArgs>) {
      const d = await getDrill(ctx, id)
      const c = d ? null : await getCollection(ctx, id)
      const thing = d ?? c
      if (!thing || !(mine(ctx, thing) || thing.visibility === 'public')) throw new ToolError(`no public drill or collection "${id}"`)
      const ref = ctx.db.doc(`users/${ctx.uid}/library/${id}`)
      if ((await ref.get()).exists) return { saved: false, already_in_library: true }
      const entry: z.infer<typeof LibraryDoc> = { kind: d ? 'item' : 'circuit', id, tags: [], savedAt: ctx.now().toISOString() }
      await ref.set(entry)
      return { saved: true, ...(d ? { drill: d.title } : { collection: c!.name }) }
    },
  },
]
