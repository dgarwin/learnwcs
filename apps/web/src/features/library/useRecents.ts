// Ratings and sessions together, per drill: what each row in Practice, Library and the circuit picker shows.
import { useMemo } from 'react'
import { useAssessments, useMySessions } from '../../data/hooks.ts'
import { recentsOf, type Recents } from './assess.ts'

/** Your recents: ratings and sessions together. Empty while they load. */
export function useRecents(): Recents {
  const ratings = useAssessments().data
  const sessions = useMySessions().data
  return useMemo(() => recentsOf(ratings ?? {}, sessions ?? []), [ratings, sessions])
}
