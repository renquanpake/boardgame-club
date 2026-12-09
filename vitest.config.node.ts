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
    // Only collect integration test files — NOT frontend component tests
    include: ['tests/integration/**/*.test.ts'],
    exclude: ['node_modules', 'tests/e2e/**', 'tests/components.test.tsx'],
    setupFiles: [],
    globals: false,
  },
})
