import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 600000,
  expect: {
    timeout: 30000,
  },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.BGC_E2E_BASE_URL ?? 'http://localhost:3001',
    actionTimeout: 30000,
    navigationTimeout: 30000,
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        // Full chromium (not headless-shell): captureScreenshot is stable under
        // CSS animations with the stripped-down headless shell.
        channel: 'chromium',
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
})
