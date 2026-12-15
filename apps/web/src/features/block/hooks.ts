// WS-LAUNCH: TanStack Query hooks for blocks, moderation, the account and
// share ids, over the DataClient methods of the same names. useBlocked() is
// the one filter every screen uses to hide blocked people.
import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { BlockedPerson, ReportAction } from '../../data/client.ts'
import { useDataClient } from '../../data/context.ts'

export const launchKeys = {
  blocked: () => ['blocked'] as const,
  adminReports: () => ['adminReports'] as const,
  shareBoardKey: () => ['shareBoardKey'] as const,
}

/** Everything that shows other people: refreshed after a block or unblock. */
const PEOPLE = ['blocked', 'friends', 'world', 'feed', 'items', 'circuits', 'leaderboard', 'nearby', 'event', 'user', 'item'] as const
const refreshPeople = (qc: QueryClient) => Promise.all(PEOPLE.map((r) => qc.invalidateQueries({ queryKey: [r] })))

/** Who I blocked. Before sign-up (no profile) it is nobody. */
export function useBlockedList() {
  const c = useDataClient()
  return useQuery({
    queryKey: launchKeys.blocked(),
    queryFn: () => c.blocked().catch((): BlockedPerson[] => []),
    staleTime: 60_000,
  })
}

export interface BlockedFilter {
  /** Uids I blocked. */
  ids: ReadonlySet<string>
  isBlocked: (uid: string | undefined | null) => boolean
  /** Keeps the entries whose person is not blocked. */
  visible: <T>(list: readonly T[] | undefined, uidOf: (t: T) => string | undefined | null) => T[]
}

/** The shared filter: blocked people's content and sprites disappear for the blocker everywhere. */
export function useBlocked(): BlockedFilter {
  const list = useBlockedList()
  return useMemo(() => {
    const ids = new Set((list.data ?? []).map((b) => b.uid))
    const isBlocked = (uid: string | undefined | null) => !!uid && ids.has(uid)
    return {
      ids,
      isBlocked,
      visible: <T,>(xs: readonly T[] | undefined, uidOf: (t: T) => string | undefined | null) =>
        (xs ?? []).filter((x) => !isBlocked(uidOf(x))),
    }
  }, [list.data])
}

export function useBlock() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (uid: string) => c.block(uid), onSuccess: () => refreshPeople(qc) })
}

export function useUnblock() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (uid: string) => c.unblock(uid), onSuccess: () => refreshPeople(qc) })
}

export function useAdminReports() {
  const c = useDataClient()
  return useQuery({ queryKey: launchKeys.adminReports(), queryFn: () => c.adminReports(), retry: false, refetchOnMount: 'always' })
}

export function useResolveReport() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: ReportAction }) => c.resolveReport(id, action),
    onSuccess: () => Promise.all(['adminReports', 'items', 'item', 'circuits', 'feed'].map((r) => qc.invalidateQueries({ queryKey: [r] }))),
  })
}

export function useDeleteAccount() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => c.deleteAccount(),
    onSuccess: () => {
      qc.clear()
    },
  })
}

/** The opaque id for my friends board picture. */
export function useShareBoardKey(enabled = true) {
  const c = useDataClient()
  return useQuery({ queryKey: launchKeys.shareBoardKey(), queryFn: () => c.shareBoardKey(), enabled, staleTime: Infinity })
}
