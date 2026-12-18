/**
 * A cheer for the month so far. Any practice is worth celebrating, and none
 * is never a failing: just an open invitation. No streaks, nothing owed.
 */
export function practiceCheer(days: number, month: string): string {
  if (days === 0) return `${month} is wide open. Any practice, any length, counts.`
  if (days === 1) return `You danced in ${month}! That counts.`
  if (days < 4) return `${days} days of dancing in ${month}. Nice!`
  if (days < 8) return `On a roll: ${days} days in ${month}!`
  if (days < 15) return `Look at you go: ${days} days in ${month}!`
  return `${days} days in ${month}. You’re a dancing machine!`
}
