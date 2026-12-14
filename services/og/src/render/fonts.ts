// The two app fonts, Pixelify Sans and Figtree, read from local @fontsource
// WOFF files (satori reads WOFF, not WOFF2). Nothing is fetched at runtime.
// The bundle copies them to dist/fonts; in dev they come from node_modules.
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface FontSpec {
  name: 'Pixelify Sans' | 'Figtree'
  weight: 400 | 500 | 600 | 700
  /** The @fontsource package and file name, e.g. figtree/files/figtree-latin-400-normal.woff */
  pkg: string
  file: string
}

const subsets = ['latin', 'latin-ext'] as const

export const FONT_SPECS: FontSpec[] = [
  ...([500, 700] as const).flatMap((w) =>
    subsets.map((s): FontSpec => ({ name: 'Pixelify Sans', weight: w, pkg: '@fontsource/pixelify-sans', file: `pixelify-sans-${s}-${w}-normal.woff` })),
  ),
  ...([400, 600, 700] as const).flatMap((w) =>
    subsets.map((s): FontSpec => ({ name: 'Figtree', weight: w, pkg: '@fontsource/figtree', file: `figtree-${s}-${w}-normal.woff` })),
  ),
]

export interface SatoriFont {
  name: string
  data: Buffer
  weight: FontSpec['weight']
  style: 'normal'
}

/** dist/fonts next to the bundle, else the @fontsource package in node_modules. */
function fontPath(spec: FontSpec): string {
  const here = dirname(fileURLToPath(import.meta.url))
  const bundled = join(here, 'fonts', spec.file)
  if (existsSync(bundled)) return bundled
  const require = createRequire(import.meta.url)
  return join(dirname(require.resolve(`${spec.pkg}/package.json`)), 'files', spec.file)
}

let loaded: SatoriFont[] | undefined

export function loadFonts(): SatoriFont[] {
  loaded ??= FONT_SPECS.map((s) => ({ name: s.name, data: readFileSync(fontPath(s)), weight: s.weight, style: 'normal' as const }))
  return loaded
}
