// Client-side fuzzy match for map search (S11). Every letter of the query must
// appear in order in the name; matches at the start of the name or of a word,
// and letters in a row, score higher.

/** A score for `name` against `query` (higher is better), or null if it does not match. */
export function fuzzyScore(query: string, name: string): number | null {
  const q = fold(query).replace(/\s+/g, '')
  const s = fold(name)
  if (!q) return 0
  let score = 0
  let qi = 0
  let prev = -2
  for (let i = 0; i < s.length && qi < q.length; i++) {
    if (s[i] !== q[qi]) continue
    let pts = 1
    if (i === 0) pts += 8
    else if (/[\s\-_'’.·]/.test(s[i - 1])) pts += 5
    if (i === prev + 1) pts += 4
    score += pts
    prev = i
    qi++
  }
  if (qi < q.length) return null
  // Whole substring matches and shorter names win ties.
  if (s.includes(fold(query).trim())) score += 6
  return score - s.length * 0.01
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** The items whose name matches, best first (ties keep their order). */
export function fuzzyFilter<T>(query: string, items: readonly T[], name: (t: T) => string): T[] {
  return items
    .map((t, i) => ({ t, i, s: fuzzyScore(query, name(t)) }))
    .filter((x): x is { t: T; i: number; s: number } => x.s !== null)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.t)
}
