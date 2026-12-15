import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// WS-LAUNCH: opt-in load runs of the jobs (npm run load:jobs). Not part of
// npm test or npm run test:emulator. Needs the Firestore emulator.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: {
    name: 'jobs-load',
    include: ['*.load.test.ts'],
    testTimeout: 1_200_000,
    hookTimeout: 1_200_000,
    fileParallelism: false,
  },
})
