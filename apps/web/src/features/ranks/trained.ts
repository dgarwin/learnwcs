// What you trained in the last four weeks, by special tag, and how it felt.
// Each drill done in a session counts once under each special tag it has
// (Other if none); its feel is the rating you gave it after that session.
// Quick practice counts under the key tags you chose that time.
import { SPECIAL_TAGS, isQuickDrill, isSpecialTag, scoring, type AssessmentDoc, type SessionDoc } from '@8bit/shared'
import { normTag } from '../library/filter.ts'

export type Feel = 'easy' | 'right' | 'hard' | 'none'
export const FEELS: readonly Feel[] = ['easy', 'right', 'hard', 'none']
export const FEEL_LABEL: Record<Feel, string> = { easy: 'easy', right: 'just right', hard: 'hard', none: 'not rated' }

export const OTHER = 'other'
export type TrainedRow = { tag: string; total: number } & Record<Feel, number>

/** The day (yyyy-mm-dd) 27 days before today: with today, four weeks. */
function since(today: string, days = 28): string {
  const d = new Date(`${today}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - (days - 1))
  return d.toISOString().slice(0, 10)
}

/** How the drill felt after the session that started at `at`: the rating saved with it, if any. */
function feelAt(a: AssessmentDoc | undefined, at: string): Feel {
  if (!a) return 'none'
  if (a.at === at) return a.rating
  return a.history?.find((h) => h.at === at)?.rating ?? 'none'
}

/**
 * One row per special tag (always all five, in order), then Other when any
 * drill had none. Drills whose tags aren't known (gone from your library) are
 * left out.
 */
export function trainedByTag(
  sessions: readonly Pick<SessionDoc, 'startedAt' | 'tz' | 'items' | 'tags'>[],
  tagsOf: (itemId: string) => readonly string[] | undefined,
  ratings: Record<string, AssessmentDoc>,
  today: string,
): TrainedRow[] {
  const from = since(today)
  const empty = (tag: string): TrainedRow => ({ tag, total: 0, easy: 0, right: 0, hard: 0, none: 0 })
  const rows = new Map<string, TrainedRow>([...SPECIAL_TAGS, OTHER].map((t) => [t, empty(t)]))
  for (const s of sessions) {
    const day = scoring.localDay(s.startedAt, s.tz)
    if (day < from || day > today) continue
    for (const id of s.items) {
      const tags = isQuickDrill(id) ? (s.tags ?? []) : tagsOf(id)
      if (!tags) continue
      const special = [...new Set(tags.map(normTag).filter(isSpecialTag))]
      const feel = feelAt(ratings[id], s.startedAt)
      for (const t of special.length ? special : [OTHER]) {
        const r = rows.get(t)!
        r[feel] += 1
        r.total += 1
      }
    }
  }
  return [...rows.values()].filter((r) => r.tag !== OTHER || r.total > 0)
}

/** "2 easy · 3 just right · 1 hard": the parts that aren't zero. */
export function feelLine(r: TrainedRow): string {
  return FEELS.filter((f) => r[f] > 0).map((f) => `${r[f]} ${FEEL_LABEL[f]}`).join(' · ')
}

