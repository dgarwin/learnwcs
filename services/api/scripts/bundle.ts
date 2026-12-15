// Bundles the service into one ESM file, dist/server.js, for the container.
// @8bit/shared is TypeScript source, so it is inlined here. firebase-admin
// stays external: its gRPC stack reads files next to its own code
// (__dirname), which an ESM bundle doesn't have. It is installed in the image
// from dist/package.json, pinned to the version in the lockfile.
// Run from anywhere: paths are relative to this file.
import { build } from 'esbuild'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(import.meta.url)
const EXTERNAL = ['firebase-admin']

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

function version(pkg: string): string {
  for (const dir of require.resolve.paths(pkg) ?? []) {
    const file = join(dir, pkg, 'package.json')
    if (existsSync(file)) return (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version
  }
  throw new Error(`${pkg} is not installed`)
}
writeFileSync(
  join(root, 'dist/package.json'),
  `${JSON.stringify({ name: 'api-runtime', private: true, type: 'module', dependencies: Object.fromEntries(EXTERNAL.map((p) => [p, version(p)])) }, null, 2)}\n`,
)
