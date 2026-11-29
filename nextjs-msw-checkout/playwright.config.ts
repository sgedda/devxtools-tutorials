import { defineConfig, devices } from '@playwright/test'

/**
 * Three Next.js servers, one per way of mocking:
 *
 *   :3000  mocked    MSW in the Next.js process (instrumentation.ts) + MSW in the browser
 *   :3001  unmocked  no MSW: the upstream API isn't running (baseline)
 *   :3003  testmode  no MSW in the app; Next's experimental test proxy hands every
 *                    server-side fetch to the Playwright test instead
 *
 * Why `next build && next start` and not `next dev`: tests run against what you ship.
 * Production mode has the real caching (data cache, prerendered shells, router cache),
 * no HMR re-running instrumentation, no on-demand compilation making the first visit to
 * each route slow, and no dev overlay in the recordings. The trade-off is a ~10 s build
 * before the run. While writing tests, run `npm run dev` and Playwright reuses that
 * server (reuseExistingServer) on :3000.
 */
const RECORDING = Boolean(process.env.RECORD_CLIPS)
// One id per `playwright test` run, inherited by the workers. Test ids include it so a run
// never reuses mock state, or Next's persistent fetch cache entries, from an earlier run.
process.env.PW_RUN_ID ??= Date.now().toString(36)
const CI = Boolean(process.env.CI)

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: RECORDING ? { mode: 'on', size: { width: 1280, height: 720 } } : 'retain-on-failure',
    launchOptions: { slowMo: RECORDING ? 200 : 0 },
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  },

  projects: [
    {
      name: 'mocked',
      use: { baseURL: 'http://localhost:3000' },
      testIgnore: ['extras/**'],
    },
    {
      // Proves that a GLOBAL server.use() leaks between tests. Runs after `mocked`
      // so its deliberate leak can't break other tests running in parallel.
      name: 'isolation',
      use: { baseURL: 'http://localhost:3000' },
      testMatch: 'extras/isolation.spec.ts',
      dependencies: ['mocked'],
    },
    {
      name: 'unmocked',
      use: { baseURL: 'http://localhost:3001' },
      testMatch: 'extras/unmocked-baseline.spec.ts',
    },
    {
      name: 'testmode',
      use: { baseURL: 'http://localhost:3003' },
      testMatch: 'extras/testmode*.spec.ts',
    },
  ],

  webServer: [
    {
      command: 'npm run build:mocked && npm run start:mocked',
      url: 'http://localhost:3000',
      reuseExistingServer: !CI,
      timeout: 180_000,
    },
    {
      command: 'npm run build:unmocked && npm run start:unmocked',
      url: 'http://localhost:3001',
      // Never reuse: anything else listening on this port would silently become the app under test.
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'ignore',
    },
    {
      command: 'npm run build:testmode && npm run start:testmode',
      url: 'http://localhost:3003',
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'ignore',
    },
  ],
})
