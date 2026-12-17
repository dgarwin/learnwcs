// TanStack Query hooks over the DataClient: one hook per method. Reads are
// queries; writes are mutations that invalidate the reads they change.
// Screens use these hooks and never call the client directly.
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { DancerLevel } from '@8bit/shared'
import type {
  AddFriendReq, CheckinReq, LibraryDoc, NearbyReq, OwnerRef, Rating, ReportReq, SessionDoc, SettingsDoc,
} from '@8bit/shared'
import type { BoardScope, CircuitInput, ItemInput, ProfilePatch } from './client.ts'
import { useDataClient } from './context.ts'

/** Query keys. The first element is the root that mutations invalidate. */
export const keys = {
  me: () => ['me'] as const,
  profile: (handle: string) => ['profile', handle] as const,
  user: (uid: string) => ['user', uid] as const,
  friends: () => ['friends'] as const,
  world: () => ['world'] as const,
  feed: () => ['feed'] as const,
  event: (eventId: string) => ['event', eventId] as const,
  items: (owner: OwnerRef) => ['items', owner.kind, owner.id] as const,
  item: (itemId: string) => ['item', itemId] as const,
  library: () => ['library'] as const,
  circuits: (owner: OwnerRef) => ['circuits', owner.kind, owner.id] as const,
  circuit: (circuitId: string) => ['circuit', circuitId] as const,
  dueDrills: (budgetSec: number) => ['dueDrills', budgetSec] as const,
  myStats: () => ['myStats'] as const,
  mySessions: () => ['mySessions'] as const,
  leaderboard: (scope: BoardScope) => ['leaderboard', scope] as const,
  nearby: () => ['nearby'] as const,
  settings: () => ['settings'] as const,
}

type Root = ReturnType<(typeof keys)[keyof typeof keys]>[0]

function invalidate(qc: QueryClient, ...roots: Root[]) {
  return Promise.all(roots.map((r) => qc.invalidateQueries({ queryKey: [r] })))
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
  return useQuery({ queryKey: keys.world(), queryFn: () => c.world() })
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
export function useItem(itemId: string) {
  const c = useDataClient()
  return useQuery({ queryKey: keys.item(itemId), queryFn: () => c.item(itemId), enabled: !!itemId })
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
export function useDueDrills(budgetSec: number) {
  const c = useDataClient()
  return useQuery({ queryKey: keys.dueDrills(budgetSec), queryFn: () => c.dueDrills(budgetSec) })
}
export function useMySessions() {
  const c = useDataClient()
  return useQuery({ queryKey: keys.mySessions(), queryFn: () => c.mySessions() })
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
    onSuccess: () => invalidate(qc, 'friends', 'world', 'feed', 'items', 'circuits', 'leaderboard'),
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
    onSuccess: () => invalidate(qc, 'items', 'item', 'library', 'dueDrills', 'profile'),
  })
}
export function useDeleteItem() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (itemId: string) => c.deleteItem(itemId),
    onSuccess: () => invalidate(qc, 'items', 'item', 'library', 'dueDrills', 'profile'),
  })
}
export function useSaveToLibrary() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ kind, id, tags }: { kind: LibraryDoc['kind']; id: string; tags?: string[] }) =>
      c.saveToLibrary(kind, id, tags),
    onSuccess: () => invalidate(qc, 'library', 'dueDrills'),
  })
}
export function useRemoveFromLibrary() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (refId: string) => c.removeFromLibrary(refId),
    onSuccess: () => invalidate(qc, 'library', 'dueDrills'),
  })
}
export function useSaveCircuit() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ input, circuitId }: { input: CircuitInput; circuitId?: string }) => c.saveCircuit(input, circuitId),
    onSuccess: () => invalidate(qc, 'circuits', 'circuit', 'library'),
  })
}
/** Unfurl is a read over POST: a mutation so it runs on demand (e.g. when a link is pasted). */
export function useUnfurl() {
  const c = useDataClient()
  return useMutation({ mutationFn: (url: string) => c.unfurl(url) })
}
/** A budget no queue fills: dueDrills(ALL_SEC) lists every smart item. */
const ALL_SEC = Number.MAX_SAFE_INTEGER
/** Every item in my smart drills (the whole queue, whatever the budget). */
export function useSmartDrills() {
  const c = useDataClient()
  return useQuery({ queryKey: keys.dueDrills(ALL_SEC), queryFn: () => c.dueDrills(ALL_SEC) })
}
export function useAddToSmartDrills() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (itemId: string) => c.addToSmartDrills(itemId),
    onSuccess: () => invalidate(qc, 'library', 'dueDrills'),
  })
}
export function useAddStarter() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (level?: DancerLevel) => c.addStarter(level),
    onSuccess: () => invalidate(qc, 'library', 'dueDrills'),
  })
}
export function useRateDrill() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, rating }: { itemId: string; rating: Rating }) => c.rateDrill(itemId, rating),
    onSuccess: () => invalidate(qc, 'dueDrills'),
  })
}
export function useLogSession() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (session: SessionDoc) => c.logSession(session),
    onSuccess: () => invalidate(qc, 'myStats', 'mySessions', 'leaderboard'),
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
export function usePoke() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ to, eventId }: { to: string; eventId?: string }) => c.poke(to, eventId),
    onSuccess: () => invalidate(qc, 'feed'),
  })
}
export function useAccount() {
  const c = useDataClient()
  return useQuery({ queryKey: ['account'] as const, queryFn: () => c.account() })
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
