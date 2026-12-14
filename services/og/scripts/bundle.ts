// Bundles the service into one ESM file, dist/server.js, for the container.
// @8bit/shared and the pixel modules from apps/web are TypeScript source, so
// they are inlined here. Two packages stay external and are installed in the
// image from dist/package.json (pinned to the versions in the lockfile):
// @resvg/resvg-js, a native addon, and firebase-admin, whose gRPC stack reads
// files next to its own code (__dirname), which an ESM bundle doesn't have.
// The fonts are copied to dist/fonts.
// Run from anywhere: paths are relative to this file.
import { build } from 'esbuild'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FONT_SPECS } from '../src/render/fonts.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(import.meta.url)
const EXTERNAL = ['@resvg/resvg-js', 'firebase-admin']

await build({
  absWorkingDir: root,
  entryPoints: ['src/server.ts'],
  outfile: 'dist/server.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  legalComments: 'none',
  external: EXTERNAL,
  // Some CommonJS dependencies call require(); give the ESM bundle one.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'info',
})

/** The installed version (some packages don't export package.json, so look in node_modules directly). */
function version(pkg: string): string {
  for (const dir of require.resolve.paths(pkg) ?? []) {
    const file = join(dir, pkg, 'package.json')
    if (existsSync(file)) return (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version
  }
  throw new Error(`${pkg} is not installed`)
}
writeFileSync(
  join(root, 'dist/package.json'),
  `${JSON.stringify({ name: 'og-runtime', private: true, type: 'module', dependencies: Object.fromEntries(EXTERNAL.map((p) => [p, version(p)])) }, null, 2)}\n`,
)
mkdirSync(join(root, 'dist/fonts'), { recursive: true })
for (const f of FONT_SPECS) {
  copyFileSync(join(dirname(require.resolve(`${f.pkg}/package.json`)), 'files', f.file), join(root, 'dist/fonts', f.file))
}
console.log(`copied ${FONT_SPECS.length} fonts to dist/fonts`)
