import { defineConfig } from 'vitest/config'

// Unit tests run on the in-memory SEED world. og.emu.test.ts needs the
// Firestore emulator with the seed loaded (npm run test:emulator from the repo
// root) and skips itself when FIRESTORE_EMULATOR_HOST is unset.
export default defineConfig({
  test: {
    name: 'og',
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
})
