import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright drives the Expo WEB build (react-native-web), served as static files.
 *
 *   web-mock  dist-web       EXPO_PUBLIC_API_MODE=mock (default): in-app fake backend
 *   web-http  dist-web-http  EXPO_PUBLIC_API_MODE=http: fetch() to the local mock server :4010
 *
 * Both projects run the same specs. Build the exports first: `npm run build:web`.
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
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 720 },
    // react-native-web renders `testID` as `data-testid`, which is Playwright's default
    // testIdAttribute, so getByTestId() works unchanged. Spelled out here to make it explicit.
    testIdAttribute: 'data-testid',
    trace: 'on-first-retry',
    video: RECORDING ? { mode: 'on', size: { width: 1280, height: 720 } } : 'retain-on-failure',
    launchOptions: { slowMo: RECORDING ? 150 : 0 },
  },
  projects: [
    { name: 'web-mock', use: { baseURL: 'http://127.0.0.1:8081' } },
    { name: 'web-http', use: { baseURL: 'http://127.0.0.1:8082' } },
  ],
  webServer: [
    { command: 'npx serve dist-web --single --listen 8081 --no-clipboard', url: 'http://127.0.0.1:8081', reuseExistingServer: !CI },
    { command: 'npx serve dist-web-http --single --listen 8082 --no-clipboard', url: 'http://127.0.0.1:8082', reuseExistingServer: !CI },
    { command: 'npm run mock-server', url: 'http://127.0.0.1:4010/products', reuseExistingServer: !CI },
  ],
})
