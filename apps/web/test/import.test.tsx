// Importing drills from a sheet: reading the cells, the summary to confirm,
// and what gets made (new collections, added to one of yours, or drills on
// their own; empty drills too).
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { SEED } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { defaultTarget, fits, runImport } from '../src/features/import/run.ts'
import { fetchSheet, parseTable, planImport, sheetCsvUrl, UNREADABLE } from '../src/features/import/sheet.ts'
import { renderApp } from './render.tsx'

const CSV = `Collection,Drill,How to,Link,Tags
Week 1,Wall sit frame,"Push your hips to the wall, then hold a tray.",https://youtu.be/TESTVIDEO01,"frame, solo"
Week 1,Boom/Tick,Tap the down beat and the up beat.,,rhythm
Week 2,Wall push-ups,,not a link,
,Loose drill,On its own.,,
,,,,
,,"No name here",,`

describe('reading a sheet', () => {
  it('parses CSV with quotes, commas and newlines, and pasted tab-separated cells', () => {
    expect(parseTable('a,"b, c","say ""hi""\nthere"\n1,2,3')).toEqual([['a', 'b, c', 'say "hi"\nthere'], ['1', '2', '3']])
    expect(parseTable('Drill\tHow to\r\nOne\tDo it\r\n')).toEqual([['Drill', 'How to'], ['One', 'Do it']])
  })
  it('groups rows into collections in order, drills on their own last, and says what it changed', () => {
    const plan = planImport(parseTable(CSV))
    expect(plan.groups.map((g) => [g.name, g.drills.map((d) => d.title)])).toEqual([
      ['Week 1', ['Wall sit frame', 'Boom/Tick']],
      ['Week 2', ['Wall push-ups']],
      ['', ['Loose drill']],
    ])
    expect(plan.drills).toBe(4)
    expect(plan.groups[0].drills[0]).toMatchObject({ row: 2, url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube', tags: ['frame', 'solo'] })
    // An empty drill: just a name.
    expect(plan.groups[1].drills[0]).toEqual({ row: 4, title: 'Wall push-ups', tags: [] })
    expect(plan.notes).toEqual([
      { row: 4, text: '“not a link” isn’t a web link, so the drill has none.' },
      { row: 7, text: 'No drill name, so it was left out.' },
    ])
  })
  it('finds the columns by their names, in any order; without a header, takes them in order', () => {
    expect(planImport([['Name', 'Week'], ['A', 'W1']]).groups).toEqual([{ name: 'W1', drills: [{ row: 2, title: 'A', tags: [] }] }])
    expect(planImport([['W1', 'A', 'do it']]).groups[0]).toMatchObject({ name: 'W1', drills: [{ row: 1, title: 'A', text: 'do it' }] })
  })
  it('reads a Google Sheets link as its CSV, from the tab in the link', async () => {
    expect(sheetCsvUrl('https://docs.google.com/spreadsheets/d/1xq7p63jHMFA5bu_5FgPw25LdSoC3lCyoZwNXkUf7zpY/edit?usp=sharing#gid=42'))
      .toBe('https://docs.google.com/spreadsheets/d/1xq7p63jHMFA5bu_5FgPw25LdSoC3lCyoZwNXkUf7zpY/export?format=csv&gid=42')
    expect(sheetCsvUrl('https://example.com/spreadsheets/d/abc')).toBeNull()
    const ok = (async () => new Response('Drill\nOne', { headers: { 'content-type': 'text/csv' } })) as unknown as typeof fetch
    expect(await fetchSheet('https://docs.google.com/spreadsheets/d/1xq7p63jHMFA5bu_5FgPw25LdSoC3lCyoZwNXkUf7zpY/edit', ok)).toEqual([['Drill'], ['One']])
    // Not shared: Google answers with its sign-in page.
    const login = (async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })) as unknown as typeof fetch
    await expect(fetchSheet('https://docs.google.com/spreadsheets/d/1xq7p63jHMFA5bu_5FgPw25LdSoC3lCyoZwNXkUf7zpY/edit', login)).rejects.toThrow(UNREADABLE)
  })
})

describe('importing', () => {
  it('makes new collections, adds to one of yours, and leaves the rest as drills, all private and in your library', async () => {
    const c = createFakeClient()
    await c.saveCircuit({ name: 'Mine', steps: [{ itemId: 'it_rio_anchor', seconds: 60 }], published: false, visibility: 'private' })
    const mine = await c.circuits({ kind: 'user', id: SEED.me })
    const existing = mine[0]
    const plan = planImport(parseTable(CSV))
    const targets = [defaultTarget(plan.groups[0], mine), { kind: 'existing' as const, circuitId: existing.id }, defaultTarget(plan.groups[2], mine)]
    expect(targets[0]).toEqual({ kind: 'new', name: 'Week 1' })
    expect(targets[2]).toEqual({ kind: 'drills' })
    const seen: number[] = []
    const res = await runImport(c, plan.groups, targets, mine, (done) => seen.push(done))
    expect(seen).toEqual([1, 2, 3, 4])
    expect(res.drills).toBe(4)
    const made = res.collections.find((x) => x.isNew)!
    const week1 = await c.circuit(made.id)
    expect(week1).toMatchObject({ name: 'Week 1', visibility: 'private', published: false })
    expect(week1!.steps).toHaveLength(2)
    const after = await c.circuit(existing.id)
    expect(after!.steps).toHaveLength(existing.steps.length + 1)
    const lib = await c.library()
    for (const id of [made.id, ...week1!.steps.map((s) => s.itemId)]) expect(lib.some((l) => l.id === id)).toBe(true)
    const loose = Object.entries(c.db.items).find(([, it]) => it.title === 'Loose drill')!
    expect(loose[1]).toMatchObject({ visibility: 'private', inStudio: false, text: 'On its own.' })
    expect(lib.some((l) => l.id === loose[0])).toBe(true)
  })
  it('a collection holds 30 drills: the rest stay drills on their own', () => {
    const g = { name: 'Big', drills: Array.from({ length: 33 }, (_, i) => ({ row: i + 2, title: `D${i}`, tags: [] })) }
    expect(fits(g, { kind: 'new', name: 'Big' }, [])).toBe(30)
    expect(fits(g, { kind: 'drills' }, [])).toBe(33)
  })
})

describe('the import screen', () => {
  it('links to the read-only sample sheet, with the steps to use it, and no other explanation', async () => {
    renderApp('/library/import')
    const sample = await screen.findByTestId('import-sample')
    expect(sample.getAttribute('href')).toMatch(/^https:\/\/docs\.google\.com\/spreadsheets\/d\//)
    expect(sample.getAttribute('target')).toBe('_blank')
    expect(screen.getByTestId('import-how').querySelectorAll('li')).toHaveLength(3)
    expect(screen.queryByText(/Only Drill is needed/)).toBeNull()
  })

  it('paste, check the summary, change where a group goes, then import', async () => {
    const user = userEvent.setup()
    const c = createFakeClient()
    const { router } = renderApp('/library', c)
    await user.click(await screen.findByTestId('library-add'))
    await user.click(await screen.findByTestId('library-import'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/library/import'))
    await user.click(await screen.findByTestId('import-paste'))
    await user.paste(CSV)
    await user.click(screen.getByTestId('import-paste-go'))
    // Nothing is made until you confirm.
    const before = Object.keys(c.db.items).length
    expect(await screen.findByTestId('import-totals')).toHaveProperty('textContent', '4 drills · 2 new collections')
    expect(within(screen.getByTestId('import-group-0')).getByText('Wall sit frame')).toBeTruthy()
    expect(within(screen.getByTestId('import-group-1')).getByText(/Empty: fill it in later/)).toBeTruthy()
    expect(screen.getByTestId('import-notes').textContent).toContain('Row 7: No drill name')
    expect(Object.keys(c.db.items)).toHaveLength(before)
    // Week 2 goes in with the drills on their own instead.
    await user.selectOptions(screen.getByTestId('import-target-1'), 'drills')
    expect(screen.getByTestId('import-totals').textContent).toBe('4 drills · 1 new collection')
    await user.click(screen.getByTestId('import-go'))
    const done = await screen.findByTestId('import-done')
    expect(done.textContent).toContain('Imported 4 drills')
    expect(Object.keys(c.db.items)).toHaveLength(before + 4)
    expect(within(done).getAllByRole('link').map((a) => a.textContent)).toContain('Week 1New collection · 2 drills›')
  })
  it('says so when nothing in it is a drill', async () => {
    const user = userEvent.setup()
    renderApp('/library/import')
    await user.click(await screen.findByTestId('import-paste'))
    await user.paste('Collection,How to\nWeek 1,something')
    await user.click(screen.getByTestId('import-paste-go'))
    expect((await screen.findByTestId('import-error')).textContent).toMatch(/didn’t find any drills/)
  })
})
