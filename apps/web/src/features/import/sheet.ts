// Importing drills from a sheet. One row a drill:
//   Collection | Drill | How to | Link | Tags | Objective
// Rows with the same Collection go into one collection, in order; rows with
// none are drills on their own. Only Drill (the name) is needed: a row with
// nothing else is an empty drill, to fill in later. The header row names the
// columns (any order, a few spellings); without one, they're taken in the
// order above. Pure, so it is unit tested without a screen.
import type { Provider } from '@8bit/shared'
import { parseVideo } from '../../media/video.ts'
import { normalizeTag } from '../library/addContentForm.ts'

export const MAX_ROWS = 200
export const MAX_STEPS = 30
const MAX_TITLE = 100
const MAX_TEXT = 2000
const MAX_OBJECTIVE = 300
const MAX_NAME = 60
const MAX_TAGS = 10

export interface ImportDrill {
  /** The sheet's row number, as Sheets shows it (1 is the first row). */
  row: number
  title: string
  objective?: string
  text?: string
  url?: string
  provider?: Provider
  tags: string[]
}

/** The drills of one collection name in the sheet ('' for drills on their own), in sheet order. */
export interface ImportGroup {
  name: string
  drills: ImportDrill[]
}

export interface ImportPlan {
  groups: ImportGroup[]
  /** Rows we changed or left out, said plainly. */
  notes: { row: number; text: string }[]
  drills: number
}

/** Cells from pasted text (Sheets copies as tab-separated) or a CSV file: quotes, commas and newlines in cells handled. */
export function parseTable(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const firstLine = text.split('\n', 1)[0] ?? ''
  const sep = firstLine.includes('\t') ? '\t' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += ch
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === sep) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

type Col = 'collection' | 'title' | 'text' | 'link' | 'tags' | 'objective'
const HEADERS: Record<Col, RegExp> = {
  collection: /^(collection|collection name|circuit|week|group|set)s?$/,
  title: /^(drill|drill name|name|title)$/,
  text: /^(how to|how-to|howto|instructions?|steps|description|text|notes?|details)$/,
  link: /^(link|url|video|video link|media)$/,
  tags: /^(tags?|hashtags?)$/,
  objective: /^(objectives?|goals?|aims?|purpose|focus|why)$/,
}
const ORDER: Col[] = ['collection', 'title', 'text', 'link', 'tags', 'objective']

function columns(header: string[]): Partial<Record<Col, number>> | null {
  const found: Partial<Record<Col, number>> = {}
  header.forEach((h, i) => {
    const k = h.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[:*]$/, '')
    for (const c of ORDER) if (found[c] === undefined && HEADERS[c].test(k)) found[c] = i
  })
  return Object.keys(found).length ? found : null
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n).trimEnd() : s)

/** The import a table makes: its collections, drills and what we had to change. */
export function planImport(table: string[][]): ImportPlan {
  const notes: ImportPlan['notes'] = []
  let rows = table.map((cells, i) => ({ n: i + 1, cells: cells.map((c) => c.trim()) })).filter((r) => r.cells.some(Boolean))
  const headed = rows.length ? columns(rows[0].cells) : null
  const col = headed ?? Object.fromEntries(ORDER.map((c, i) => [c, i]))
  if (headed) rows = rows.slice(1)
  // A header row without a Drill column: there's nothing to name the drills by.
  if (headed && headed.title === undefined) return { groups: [], notes: [{ row: 1, text: 'There’s no Drill column, for the drills’ names.' }], drills: 0 }
  if (rows.length > MAX_ROWS) {
    notes.push({ row: rows[MAX_ROWS].n, text: `Only the first ${MAX_ROWS} drills are imported at once. Import the rest after.` })
    rows = rows.slice(0, MAX_ROWS)
  }
  const at = (cells: string[], c: Col) => (col[c] === undefined ? '' : cells[col[c]!] ?? '')

  const groups: ImportGroup[] = []
  const byName = new Map<string, ImportGroup>()
  let drills = 0
  for (const { n, cells } of rows) {
    const rawTitle = at(cells, 'title')
    if (!rawTitle) {
      notes.push({ row: n, text: 'No drill name, so it was left out.' })
      continue
    }
    const title = clip(rawTitle.replace(/\s+/g, ' '), MAX_TITLE)
    if (title.length < rawTitle.replace(/\s+/g, ' ').length) notes.push({ row: n, text: `The name was cut to ${MAX_TITLE} characters.` })
    const d: ImportDrill = { row: n, title, tags: [] }
    const text = at(cells, 'text')
    if (text) {
      d.text = clip(text, MAX_TEXT)
      if (d.text.length < text.length) notes.push({ row: n, text: `How to was cut to ${MAX_TEXT} characters.` })
    }
    const objective = at(cells, 'objective')
    if (objective) {
      d.objective = clip(objective, MAX_OBJECTIVE)
      if (d.objective.length < objective.length) notes.push({ row: n, text: `The objective was cut to ${MAX_OBJECTIVE} characters.` })
    }
    const link = at(cells, 'link')
    if (link) {
      const v = parseVideo(link)
      if (v) {
        d.url = v.url
        d.provider = v.provider
      } else notes.push({ row: n, text: `“${clip(link, 40)}” isn’t a web link, so the drill has none.` })
    }
    const tags = [...new Set(at(cells, 'tags').split(/[,;\s]+/).map(normalizeTag).filter(Boolean))]
    if (tags.length > MAX_TAGS) notes.push({ row: n, text: `Only the first ${MAX_TAGS} tags were kept.` })
    d.tags = tags.slice(0, MAX_TAGS)

    const name = clip(at(cells, 'collection').replace(/\s+/g, ' '), MAX_NAME)
    let g = byName.get(name.toLowerCase())
    if (!g) {
      g = { name, drills: [] }
      byName.set(name.toLowerCase(), g)
      groups.push(g)
    }
    g.drills.push(d)
    drills++
  }
  // Drills on their own last, after the collections.
  groups.sort((a, b) => Number(!a.name) - Number(!b.name))
  return { groups, notes, drills }
}

/** The CSV of a Google Sheets link (the tab in the link, or the first). Null if it isn't one. */
export function sheetCsvUrl(link: string): string | null {
  let u: URL
  try {
    u = new URL(link.trim())
  } catch {
    return null
  }
  if (u.hostname !== 'docs.google.com') return null
  const id = /^\/spreadsheets\/d\/([A-Za-z0-9_-]{10,100})/.exec(u.pathname)?.[1]
  if (!id) return null
  const gid = /(?:^|[#&?])gid=(\d+)/.exec(`${u.search}${u.hash}`)?.[1]
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ''}`
}

/** Reads a Google Sheet shared with "Anyone with the link". */
export async function fetchSheet(link: string, fetcher: typeof fetch = fetch): Promise<string[][]> {
  const url = sheetCsvUrl(link)
  if (!url) throw new Error('That isn’t a Google Sheets link.')
  let res: Response
  try {
    res = await fetcher(url, { credentials: 'omit', referrerPolicy: 'no-referrer' })
  } catch {
    throw new Error(UNREADABLE)
  }
  const type = res.headers.get('content-type') ?? ''
  // A sheet that isn't shared answers with Google's sign-in page, not a CSV.
  if (!res.ok || type.includes('text/html')) throw new Error(UNREADABLE)
  return parseTable(await res.text())
}

export const UNREADABLE = 'We couldn’t open that sheet. In Google Sheets, tap Share and set it to Anyone with the link, or copy the cells and paste them here.'
