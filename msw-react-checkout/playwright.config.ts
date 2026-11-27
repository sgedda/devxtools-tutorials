import { defineConfig, devices } from '@playwright/test'

/**
 * `npm run test:e2e`     → fast, headless E2E suite (videos only kept for failures)
 * `npm run record:clips` → same specs, slowed down a little and recorded for the tutorial
 */
const RECORDING = Boolean(process.env.RECORD_CLIPS)
const CI = Boolean(process.env.CI)

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],

  use: {
    // The mocked dev server. Step 1 overrides this with the unmocked one.
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: RECORDING ? { mode: 'on', size: { width: 1280, height: 720 } } : 'retain-on-failure',
    // A small delay between actions makes recordings easy to follow. Never slow down the real suite.
    launchOptions: { slowMo: RECORDING ? 200 : 0 },
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
    },
  ],

  // Playwright starts (or reuses) both dev servers before the tests and stops them afterwards.
  webServer: [
    {
      // Vite dev server with MSW intercepting /api/* in the browser.
      command: 'npm run dev',
      url: 'http://localhost:5173',
      reuseExistingServer: !CI,
    },
    {
      // Same app with VITE_ENABLE_MSW=false: /api/* goes to a backend that isn't running.
      command: 'npm run dev:unmocked',
      url: 'http://localhost:5174',
      reuseExistingServer: !CI,
      stdout: 'ignore',
      stderr: 'ignore',
    },
  ],
})
