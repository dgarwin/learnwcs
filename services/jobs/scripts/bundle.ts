// Bundles the functions into dist/index.js for `firebase deploy --only functions`.
// @8bit/shared is TypeScript source, so it is inlined; firebase-admin and
// firebase-functions stay external (installed from dist/package.json).
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const pkg = JSON.parse(readFileSync(`${root}/package.json`, 'utf8')) as { dependencies: Record<string, string> }

await build({
  absWorkingDir: root,
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  legalComments: 'none',
  external: ['firebase-admin', 'firebase-functions'],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'info',
})

writeFileSync(`${root}/dist/package.json`, JSON.stringify({
  name: '8bit-jobs',
  private: true,
  type: 'module',
  main: 'index.js',
  engines: { node: '22' },
  dependencies: {
    'firebase-admin': pkg.dependencies['firebase-admin'],
    'firebase-functions': pkg.dependencies['firebase-functions'],
  },
}, null, 2))
