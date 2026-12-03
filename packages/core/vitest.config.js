import { defineConfig } from 'vitest/config'

// The package's own tests run in plain Node: no jsdom, no Vue, no app aliases.
export default defineConfig({
  test: {
    name: 'core',
    environment: 'node',
    include: ['test/**/*.test.js'],
  },
})
