import { defineConfig } from 'vitest/config'

// One test run for the whole repo. Each workspace that has tests is a project.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*', 'services/*', 'scripts/posters'],
  },
})
