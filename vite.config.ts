/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    target: 'es2020',
    // No manualChunks: the react/react-dom/jsx-runtime export-name collision
    // under manual splitting produced a prod bundle whose React namespace
    // resolved to jsx-runtime (useState undefined, blank page). Rollup's
    // default splitting is correct; e2e now covers :3001's dist directly.
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: 'src/test-setup.ts',
    css: true,
    exclude: ['node_modules', 'tests/e2e/**', 'server/**', 'tests/server/**', 'tests/integration/**'],
    // Force Mock adapter in unit tests — prevents .env VITE_USE_HTTP=true
    // from leaking into the test environment and causing network-delay failures.
    env: {
      VITE_USE_HTTP: 'false',
      VITE_API_URL: '',
      VITE_WS_URL: '',
    },
  },
  server: {
    port: 5174,
    host: true,
    allowedHosts: ['.monkeycode-ai.online'],
    proxy: {
      '/api': 'http://localhost:3001',
      '/ws': {
        target: 'ws://localhost:3001',
        ws: true,
      },
    },
  },
  preview: {
    port: 4174,
    host: true,
  },
})
