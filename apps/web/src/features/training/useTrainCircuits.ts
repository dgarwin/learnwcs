import type { CircuitDoc, WithId } from '@8bit/shared'
import { useCircuits, useLibrary, useMe } from '../../data/hooks.ts'

/** The circuits you can play: your own first, then the ones you saved from others; each once. Not the archived ones. */
export function useTrainCircuits() {
  const me = useMe()
  const library = useLibrary()
  const mine = useCircuits({ kind: 'user', id: me.data?.id ?? '' })
  const circuits: WithId<CircuitDoc>[] = []
  const seen = new Set<string>((library.data ?? []).filter((l) => l.archivedAt).map((l) => l.id))
  for (const c of [...(mine.data ?? []), ...(library.data ?? []).flatMap((l) => (l.circuit ? [l.circuit] : []))]) {
    if (!seen.has(c.id)) {
      seen.add(c.id)
      circuits.push(c)
    }
  }
  return { circuits, ready: !!(library.data && mine.data), pending: library.isPending, error: library.error ?? mine.error, meId: me.data?.id }
}
