import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

// Two projects, one `npx vitest run`:
//  • app  — the Nuxt app's tests (jsdom, Vue, the `@` alias);
//  • core — packages/core, in plain Node with its own config.
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': resolve(__dirname, './'),
      // Nuxt's #app (useState, useRoute, ...) has no runtime under Vitest;
      // composables import it, so point it at a small mock.
      '#app': resolve(__dirname, './tests/mocks/nuxt-app.js'),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'app',
          environment: 'jsdom',
          globals: true,
          setupFiles: ['./tests/setup.js'],
          include: ['tests/**/*.test.js'],
        },
      },
      'packages/*',
    ],
  },
})
