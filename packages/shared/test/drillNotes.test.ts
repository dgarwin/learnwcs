import { describe, expect, it } from 'vitest'
import { drillNotes } from '../src/index.ts'

const at = (d: number) => new Date(Date.UTC(2026, 11, d)).toISOString()

describe('drill notes', () => {
  it('one per session, oldest first; writing again replaces it, empty takes it away', () => {
    let n = drillNotes.withNote(undefined, at(3), '  Rushed the 6  ')
    n = drillNotes.withNote(n, at(1), 'First')
    expect(n).toEqual([{ at: at(1), text: 'First' }, { at: at(3), text: 'Rushed the 6' }])
    n = drillNotes.withNote(n, at(3), 'Better')
    expect(drillNotes.noteAt(n, at(3))).toBe('Better')
    expect(drillNotes.withNote(n, at(1), '   ')).toEqual([{ at: at(3), text: 'Better' }])
  })
  it('keeps the last 100, each cut to 280 characters', () => {
    let n: ReturnType<typeof drillNotes.withNote> = []
    for (let i = 0; i < 105; i++) n = drillNotes.withNote(n, new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString(), 'x'.repeat(300))
    expect(n).toHaveLength(100)
    expect(n[0].at).toBe(new Date(Date.UTC(2026, 0, 6)).toISOString())
    expect(n[0].text).toHaveLength(280)
  })
})
