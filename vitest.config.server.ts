import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/server/**/*.test.ts'],
    exclude: ['node_modules', 'tests/e2e/**'],
    setupFiles: [],
    globals: false,
    testTimeout: 30000,
  },
})
