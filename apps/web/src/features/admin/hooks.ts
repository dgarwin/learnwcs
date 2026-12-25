import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AdminEventReq } from '@8bit/shared'
import { DataError } from '../../data/client.ts'
import { useDataClient } from '../../data/context.ts'

/** True when the error means "not a moderator". */
export const isForbidden = (e: unknown) => e instanceof DataError && (e.code === 'forbidden' || e.code === 'unauthenticated')

export const adminKeys = {
  events: () => ['adminEvents'] as const,
  people: (q: string) => ['adminPeople', q] as const,
  bugs: () => ['adminBugs'] as const,
}

export function useAdminEvents() {
  const c = useDataClient()
  return useQuery({ queryKey: adminKeys.events(), queryFn: () => c.adminEvents(), retry: false })
}

export function useSaveEvent() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: AdminEventReq) => c.saveEvent(req),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['adminEvents'] }), qc.invalidateQueries({ queryKey: ['world'] }), qc.invalidateQueries({ queryKey: ['worldExtras'] })]),
  })
}

export function useAdminPeople(q: string) {
  const c = useDataClient()
  return useQuery({ queryKey: adminKeys.people(q), queryFn: () => c.adminPeople(q), retry: false })
}

export function useSetCoach() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ uid, coach }: { uid: string; coach: boolean }) => c.setCoach(uid, coach),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['adminPeople'] }),
  })
}

export function useAdminBugs() {
  const c = useDataClient()
  return useQuery({ queryKey: adminKeys.bugs(), queryFn: () => c.adminBugs(), retry: false })
}

export function useCloseBug() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => c.closeBug(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.bugs() }),
  })
}
