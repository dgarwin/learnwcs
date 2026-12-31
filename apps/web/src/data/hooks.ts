// TanStack Query hooks over the DataClient: one hook per method. Reads are
// queries; writes are mutations that invalidate the reads they change.
// Screens use these hooks and never call the client directly.
import { useMutation, useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef } from 'react'
import type { SmartPickReq, SmartSkipReq } from '@8bit/shared'
import type { Assessment, AssessmentDoc, BugReq, CircuitDoc, ItemDoc, StarterReq, WithId } from '@8bit/shared'
import type {
  AddFriendReq, CheckinReq, LibraryDoc, NearbyReq, OwnerRef, ReportReq, SessionDoc, SettingsDoc,
} from '@8bit/shared'
import { DataError, missingDrills, withExtras, type BoardScope, type CircuitInput, type DataClient, type ItemInput, type LibraryEntry, type ProfilePatch, type ShareInput } from './client.ts'
import { useDataClient } from './context.ts'
import { track } from '../analytics/activity.ts'
import { circuitInput, circuitPublicity, isPublicItem, itemInput, itemPublicity, linkId } from '../features/content/publicity.ts'

/** Query keys. The first element is the root that mutations invalidate. */
export const keys = {
  me: () => ['me'] as const,
  profile: (handle: string) => ['profile', handle] as const,
  user: (uid: string) => ['user', uid] as const,
  friends: () => ['friends'] as const,
  world: () => ['world'] as const,
  worldExtras: () => ['worldExtras'] as const,
  feed: () => ['feed'] as const,
  event: (eventId: string) => ['event', eventId] as const,
  items: (owner: OwnerRef) => ['items', owner.kind, owner.id] as const,
  item: (itemId: string) => ['item', itemId] as const,
  library: () => ['library'] as const,
  circuits: (owner: OwnerRef) => ['circuits', owner.kind, owner.id] as const,
  circuit: (circuitId: string) => ['circuit', circuitId] as const,
  myStats: () => ['myStats'] as const,
  mySessions: () => ['mySessions'] as const,
  assessments: () => ['assessments'] as const,
  drillNotes: (itemId: string) => ['drillNotes', itemId] as const,
  historyShared: () => ['historyShared'] as const,
  friendHistory: (uid: string) => ['friendHistory', uid] as const,
  leaderboard: (scope: BoardScope) => ['leaderboard', scope] as const,
  nearby: () => ['nearby'] as const,
  settings: () => ['settings'] as const,
}

type Root = ReturnType<(typeof keys)[keyof typeof keys]>[0]

function invalidate(qc: QueryClient, ...roots: Root[]) {
  // The map's roads and "new" marks change with the world.
  const all: Root[] = roots.includes('world') ? [...roots, 'worldExtras'] : roots
  return Promise.all(all.map((r) => qc.invalidateQueries({ queryKey: [r] })))
}

// ---- reads ----

export function useMe() {
  const c = useDataClient()
  return useQuery({ queryKey: keys.me(), queryFn: () => c.me() })
}
export function useProfile(handle: string) {
  const c = useDataClient()
  return useQuery({ queryKey: keys.profile(handle), queryFn: () => c.profile(handle), enabled: !!handle })
}
export function useUser(uid: string) {
  const c = useDataClient()
  return useQuery({ queryKey: keys.user(uid), queryFn: () => c.user(uid), enabled: !!uid })
}
export function useFriends() {
  const c = useDataClient()
  return useQuery({ queryKey: keys.friends(), queryFn: () => c.friends() })
}
export function useWorld() {
  const c = useDataClient()
  const world = useQuery({ queryKey: keys.world(), queryFn: () => c.world() })
  // Roads between friends and the "new" marks: fetched alongside, never waited for.
  const extras = useQuery({ queryKey: keys.worldExtras(), queryFn: () => c.worldExtras() })
  const data = useMemo(() => (world.data ? withExtras(world.data, extras.data) : undefined), [world.data, extras.data])
  return { ...world, data } as typeof world
}
export function useSinceLastTime() {
  const c = useDataClient()
  return useQuery({ queryKey: keys.feed(), queryFn: () => c.sinceLastTime() })
}
export function useEvent(eventId: string) {
  const c = useDataClient()
  return useQuery({ queryKey: keys.event(eventId), queryFn: () => c.event(eventId), enabled: !!eventId })
}
export function useItems(owner: OwnerRef) {
  const c = useDataClient()
  return useQuery({ queryKey: keys.items(owner), queryFn: () => c.items(owner), enabled: !!owner.id })
}
/** Discover: the newest public drills and collections of other dancers, and the most copied drills. */
export function useDiscoverDrills() {
  const c = useDataClient()
  return useQuery({ queryKey: ['discover', 'drills'], queryFn: () => c.discoverDrills(), staleTime: 5 * 60_000 })
}
export function useDiscoverCollections() {
  const c = useDataClient()
  return useQuery({ queryKey: ['discover', 'collections'], queryFn: () => c.discoverCollections(), staleTime: 5 * 60_000 })
}
/** A drill's Spotify song name: looked up once, then kept. */
export function useSongTitle(url: string | undefined) {
  const c = useDataClient()
  return useQuery({ queryKey: ['song', url], queryFn: () => c.songTitle(url!), enabled: !!url, staleTime: Infinity, gcTime: Infinity, retry: false })
}
export function useTopDrills() {
  const c = useDataClient()
  return useQuery({ queryKey: ['discover', 'top'], queryFn: () => c.topDrills(), staleTime: 60 * 60_000 })
}
export function useItem(itemId: string) {
  const c = useDataClient()
  return useQuery({ queryKey: keys.item(itemId), queryFn: () => c.item(itemId), enabled: !!itemId })
}
/** Several items at once (each its own cached query): the drills of a session, say. */
export function useItemsById(ids: readonly string[]) {
  const c = useDataClient()
  return useQueries({ queries: ids.map((id) => ({ queryKey: keys.item(id), queryFn: () => c.item(id) })) })
}
export function useLibrary() {
  const c = useDataClient()
  return useQuery({ queryKey: keys.library(), queryFn: () => c.library() })
}
export function useCircuits(owner: OwnerRef) {
  const c = useDataClient()
  return useQuery({ queryKey: keys.circuits(owner), queryFn: () => c.circuits(owner), enabled: !!owner.id })
}
export function useCircuit(circuitId: string) {
  const c = useDataClient()
  return useQuery({ queryKey: keys.circuit(circuitId), queryFn: () => c.circuit(circuitId), enabled: !!circuitId })
}
/** Several circuits at once (Practice plays any number of them): settled once every one has loaded or is gone. */
export function useCircuitsById(ids: readonly string[]) {
  const c = useDataClient()
  return useQueries({
    queries: ids.map((id) => ({ queryKey: keys.circuit(id), queryFn: () => c.circuit(id) })),
    combine: (rs) => ({
      data: rs.every((r) => r.isSuccess) ? rs.map((r) => r.data ?? null) : undefined,
      isPending: rs.some((r) => r.isPending),
      error: rs.find((r) => r.error)?.error ?? null,
    }),
  })
}
export function useMySessions() {
  const c = useDataClient()
  return useQuery({ queryKey: keys.mySessions(), queryFn: () => c.mySessions() })
}
/** How each drill felt the last time (by item id); empty while signed out. */
export function useAssessments() {
  const c = useDataClient()
  const me = useMe()
  return useQuery({ queryKey: keys.assessments(), queryFn: () => c.assessments(), enabled: !!me.data })
}
/** A share link's drill or collection (no sign-in needed). */
export function useShared(shareId: string) {
  const c = useDataClient()
  return useQuery({
    queryKey: ['shared', shareId],
    queryFn: () => c.shared(shareId),
    enabled: !!shareId,
    // A link opened the moment it was sent may still be saving: look again for a few seconds.
    refetchInterval: (q) => (q.state.data === null && q.state.dataUpdateCount < 5 ? 1000 : false),
  })
}

/** Sends a bug report. */
// ---- Smart training ----
export function useSmartSkips() {
  const c = useDataClient()
  return useQuery({ queryKey: ['smart', 'skips'], queryFn: () => c.smartSkips() })
}
export function useSmartPick() {
  const c = useDataClient()
  return useMutation({ mutationFn: (req: SmartPickReq) => c.smartPick(req) })
}
/** A drill skipped in a Smart training session. Not awaited by anyone: losing one is fine. */
export function useSmartSkip() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: SmartSkipReq) => c.smartSkip(req),
    onSettled: () => qc.invalidateQueries({ queryKey: ['smart', 'skips'] }),
  })
}

export function useReportBug() {
  const c = useDataClient()
  return useMutation({ mutationFn: (req: BugReq) => c.reportBug(req) })
}

export function useAssess() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, rating, at }: { itemId: string; rating: Assessment; at: string }) => c.assess(itemId, rating, at),
    onSuccess: (doc, { itemId }) => {
      track('drill_rated', { drill: itemId, rating: doc.rating })
      qc.setQueryData(keys.assessments(), (prev: Record<string, AssessmentDoc> | undefined) => ({ ...prev, [itemId]: doc }))
    },
  })
}

/** What you wrote about a drill, oldest first. Only yours. */
export function useDrillNotes(itemId: string) {
  const c = useDataClient()
  const me = useMe()
  return useQuery({ queryKey: keys.drillNotes(itemId), queryFn: () => c.drillNotes(itemId), enabled: !!me.data && !!itemId })
}

/** Writes this session's note on a drill (empty takes it away). */
export function useSetDrillNote() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, at, text }: { itemId: string; at: string; text: string }) => c.setDrillNote(itemId, at, text),
    onSuccess: (notes, { itemId }) => {
      qc.setQueryData(keys.drillNotes(itemId), notes)
    },
  })
}

/** Whether friends may see your drill history. */
/** Star or unstar something in your library (starred is listed first). Shown at once, saved behind. */
export function useStarInLibrary() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; starred: boolean }) => c.starInLibrary(v.id, v.starred),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: keys.library() })
      const prev = qc.getQueryData<LibraryEntry[]>(keys.library())
      if (prev) qc.setQueryData<LibraryEntry[]>(keys.library(), prev.map((e) => {
        if (e.id !== v.id) return e
        const { starred: _s, ...rest } = e
        return v.starred ? { ...rest, starred: true as const } : rest
      }))
      return { prev }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.library(), ctx.prev)
    },
    onSettled: () => invalidate(qc, 'library'),
  })
}

/** Your keys for AI assistants (Settings › Connect an AI). */
export function useApiKeys() {
  const c = useDataClient()
  const me = useMe()
  return useQuery({ queryKey: ['apiKeys'], queryFn: () => c.apiKeys(), enabled: !!me.data })
}
export function useMakeApiKey() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (name: string) => c.makeApiKey(name), onSuccess: () => qc.invalidateQueries({ queryKey: ['apiKeys'] }) })
}
export function useRevokeApiKey() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: string) => c.revokeApiKey(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['apiKeys'] }) })
}

export function useHistoryShared() {
  const c = useDataClient()
  const me = useMe()
  return useQuery({ queryKey: keys.historyShared(), queryFn: () => c.historyShared(), enabled: !!me.data })
}
export function useSetHistoryShared() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (shared: boolean) => c.setHistoryShared(shared),
    onSuccess: (_, shared) => qc.setQueryData(keys.historyShared(), shared),
  })
}
/** A friend's drill history, if they share it; null when they don't. */
export function useFriendHistory(uid: string | undefined) {
  const c = useDataClient()
  const me = useMe()
  return useQuery({ queryKey: keys.friendHistory(uid ?? ''), queryFn: () => c.friendHistory(uid!), enabled: !!me.data && !!uid && uid !== me.data?.id })
}
export function useMyStats() {
  const c = useDataClient()
  return useQuery({ queryKey: keys.myStats(), queryFn: () => c.myStats() })
}
export function useLeaderboard(scope: BoardScope) {
  const c = useDataClient()
  return useQuery({ queryKey: keys.leaderboard(scope), queryFn: () => c.leaderboard(scope) })
}
export function useNearby() {
  const c = useDataClient()
  return useQuery({ queryKey: keys.nearby(), queryFn: () => c.nearby() })
}
export function useSettings() {
  const c = useDataClient()
  return useQuery({ queryKey: keys.settings(), queryFn: () => c.settings() })
}

// ---- writes ----

export function useSaveMe() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (patch: ProfilePatch & { handle?: string }) => c.saveMe(patch),
    onSuccess: (me) => {
      qc.setQueryData(keys.me(), me)
      return invalidate(qc, 'profile', 'user', 'world', 'leaderboard')
    },
  })
}
export function useClaimHandle() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (handle: string) => c.claimHandle(handle),
    onSuccess: () => invalidate(qc, 'profile'),
  })
}
export function useAddFriend() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: AddFriendReq) => c.addFriend(req),
    onSuccess: (_, req) => {
      track('friend_added', { via: req.via })
      return invalidate(qc, 'friends', 'world', 'feed', 'items', 'circuits', 'leaderboard')
    },
  })
}
export function useAddPlace() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (eventCode: string) => c.addPlace(eventCode),
    onSuccess: () => invalidate(qc, 'world', 'feed'),
  })
}
/** The dances we know, for Settings › Location. */
export function useDances() {
  const c = useDataClient()
  return useQuery({ queryKey: ['dances'], queryFn: () => c.dances(), staleTime: 3_600_000 })
}
/** Where you are for the Local board, or null when you haven't said. */
export function useMyLocation() {
  const c = useDataClient()
  const me = useMe()
  return useQuery({ queryKey: ['myLocation'], queryFn: () => c.myLocation(), enabled: !!me.data })
}
export function useSetLocation() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (loc: { geohash4: string; label: string } | null) => (loc ? c.setLocation(loc) : c.clearLocation().then(() => null)),
    onSuccess: (doc) => {
      qc.setQueryData(['myLocation'], doc)
      return qc.invalidateQueries({ queryKey: ['leaderboard', 'local'] })
    },
  })
}
export function useFindLocalDance() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (at: { lat: number; lng: number }) => c.findLocalDance(at),
    onSuccess: () => invalidate(qc, 'world', 'feed', 'me', 'leaderboard'),
  })
}
export function useSaveItem() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ input, itemId }: { input: ItemInput; itemId?: string }) => c.saveItem(input, itemId),
    onSuccess: (_, { input, itemId }) => {
      track('drill_saved', { provider: input.provider ?? 'none', edit: !!itemId })
      return invalidate(qc, 'items', 'item', 'library', 'profile')
    },
  })
}
export function useDeleteItem() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (itemId: string) => c.deleteItem(itemId),
    onSuccess: () => invalidate(qc, 'items', 'item', 'library', 'profile'),
  })
}
export function useDeleteCircuit() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (circuitId: string) => c.deleteCircuit(circuitId),
    onSuccess: () => invalidate(qc, 'circuits', 'circuit', 'library', 'profile'),
  })
}
export function useSaveToLibrary() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ kind, id, tags }: { kind: LibraryDoc['kind']; id: string; tags?: string[] }) => {
      const entry = await c.saveToLibrary(kind, id, tags)
      // A circuit is a collection of your drills: saving one brings its drills into your library too.
      if (kind === 'circuit') await adoptDrills(c, await c.library())
      return entry
    },
    onSuccess: () => invalidate(qc, 'library'),
  })
}
/**
 * Saves to your library each drill your circuits use that it lacks
 * (missingDrills). One that is gone or no longer shared is skipped: the
 * circuit still plays, with that step marked as missing.
 */
export async function adoptDrills(c: DataClient, entries: readonly LibraryEntry[]): Promise<number> {
  let added = 0
  for (const id of missingDrills(entries)) {
    try {
      await c.saveToLibrary('item', id)
      added++
    } catch {
      // Gone or private: nothing to bring.
    }
  }
  return added
}

/**
 * Keeps the library whole: when it loads with a circuit whose drills aren't in
 * it (a circuit from before circuits brought their drills), brings them in,
 * once per drill per visit.
 */
export function useCircuitDrillsInLibrary() {
  const c = useDataClient()
  const qc = useQueryClient()
  const library = useLibrary()
  const tried = useRef(new Set<string>())
  useEffect(() => {
    if (!library.data) return
    const todo = missingDrills(library.data).filter((id) => !tried.current.has(id))
    if (todo.length === 0) return
    for (const id of todo) tried.current.add(id)
    void adoptDrills(c, library.data).then((n) => {
      if (n > 0) void invalidate(qc, 'library')
    })
  }, [c, qc, library.data])
}

export function useRemoveFromLibrary() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (refId: string) => c.removeFromLibrary(refId),
    onSuccess: () => invalidate(qc, 'library'),
  })
}
/** In Discover or not: one of your public drills or collections (opt-in). */
export function useSetDiscover() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (t: { kind: 'item'; item: WithId<ItemDoc>; on: boolean } | { kind: 'circuit'; circuit: WithId<CircuitDoc>; on: boolean }) => {
      if (t.kind === 'item') await c.saveItem({ ...itemInput(t.item), discover: t.on }, t.item.id)
      else await c.saveCircuit({ ...circuitInput(t.circuit), discover: t.on }, t.circuit.id)
    },
    onSuccess: () => invalidate(qc, 'items', 'item', 'circuits', 'circuit', 'library'),
  })
}

/**
 * Make public, or make private: a drill or one of your collections. Making a
 * collection public makes its drills of yours public too, so whoever opens it
 * can see them. Making something private takes its share link down.
 */
export type PublicTarget = { kind: 'item'; item: WithId<ItemDoc>; pub: boolean } | { kind: 'circuit'; circuit: WithId<CircuitDoc>; pub: boolean }

/** useSetPublic's work, for one thing at a time (the library's bulk edit uses it too). */
export async function setPublic(c: DataClient, t: PublicTarget): Promise<void> {
  const me = await c.me()
  if (!me) throw new DataError('unauthenticated', 'make your dancer first')
  if (t.kind === 'item') {
    await c.saveItem({ ...itemInput(t.item), ...itemPublicity(t.pub) }, t.item.id)
    if (!t.pub) await c.unshare(linkId('d', me.id, t.item.id)).catch(() => {})
    return
  }
  if (t.pub) {
    const drills = await Promise.all([...new Set(t.circuit.steps.map((s) => s.itemId))].map((id) => c.item(id).catch(() => null)))
    for (const it of drills) {
      if (it && it.owner.kind === 'user' && it.owner.id === me.id && !isPublicItem(it)) await c.saveItem({ ...itemInput(it), ...itemPublicity(true) }, it.id)
    }
  }
  await c.saveCircuit({ ...circuitInput(t.circuit), ...circuitPublicity(t.pub) }, t.circuit.id)
  if (!t.pub) await c.unshare(linkId('c', me.id, t.circuit.id)).catch(() => {})
}

export function useSetPublic() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (t: PublicTarget) => setPublic(c, t),
    onSuccess: () => invalidate(qc, 'items', 'item', 'circuits', 'circuit', 'library', 'profile'),
  })
}

/** Saves a share link's copy of a drill or collection (its id is yours alone: features/content/publicity.ts linkId). Returns the id it saved under. */
export function useShareLink() {
  const c = useDataClient()
  return useMutation({ mutationFn: ({ input, id }: { input: ShareInput; id: string }) => c.share(input, id) })
}

/** Takes your own share link down (a drill or collection was made private). Never fails: there may be no link. */
export function useUnshare() {
  const c = useDataClient()
  return useMutation({ mutationFn: (shareId: string) => c.unshare(shareId).catch(() => {}) })
}

export function useSaveCircuit() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ input, circuitId }: { input: CircuitInput; circuitId?: string }) => c.saveCircuit(input, circuitId),
    onSuccess: (_, { input, circuitId }) => {
      track('circuit_saved', { steps: input.steps.length, published: !!input.published, edit: !!circuitId })
      return invalidate(qc, 'circuits', 'circuit', 'library')
    },
  })
}
export function useAddStarter() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req?: StarterReq) => c.addStarter(req),
    onSuccess: () => invalidate(qc, 'library'),
  })
}
export function useLogSession() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (session: SessionDoc) => c.logSession(session),
    onSuccess: (_, s) => {
      track('session_done', { kind: s.kind === 'smart' ? 'item' : s.kind, seconds: s.seconds, drills: s.items.length })
      return invalidate(qc, 'myStats', 'mySessions', 'leaderboard')
    },
  })
}
export function useCheckin() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: CheckinReq) => c.checkin(req),
    onSuccess: () => invalidate(qc, 'event', 'nearby'),
  })
}
export function useSetNearby() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: NearbyReq) => c.setNearby(req),
    onSuccess: (res) => qc.setQueryData(keys.nearby(), res),
  })
}
/** How you're signed in. `enabled: false` waits (it can load the sign-in code). */
export function useAccount({ enabled = true }: { enabled?: boolean } = {}) {
  const c = useDataClient()
  return useQuery({ queryKey: ['account'] as const, queryFn: () => c.account(), enabled })
}

export function useChangeEmail() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (email: string) => c.changeEmail(email),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['account'] }),
  })
}

export function useSaveSettings() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (patch: Partial<SettingsDoc>) => c.saveSettings(patch),
    onSuccess: (s) => qc.setQueryData(keys.settings(), s),
  })
}
export function useRegisterPush() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => c.registerPush(token),
    onSuccess: () => invalidate(qc, 'settings'),
  })
}
export function useReport() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: ReportReq) => c.report(req),
    onSuccess: () => invalidate(qc, 'friends', 'world', 'feed', 'items', 'leaderboard'),
  })
}
