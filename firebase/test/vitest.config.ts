import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Rules tests: npm run test:rules (needs the Firestore emulator on
// FIRESTORE_EMULATOR_HOST; npm run test:emulator starts one).
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: {
    name: 'rules',
    include: ['**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Tests share one emulator database and clear it between tests.
    fileParallelism: false,
  },
})
