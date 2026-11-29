import { expect, test } from '@playwright/test'

/**
 * Baseline: the same app with MSW switched off (`npm run build:unmocked`, port 3001) and
 * no upstream API running. This is what CI sees without mocks: every server-side fetch
 * fails, so the pages can only show their error states. Point NEXT_PUBLIC_API_URL at a
 * real API to run the app unmocked for real.
 */
test('without MSW the catalog cannot load and the error boundary explains why', async ({ page }) => {
  const workerRequests: string[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('/mockServiceWorker.js')) workerRequests.push(r.url())
  })

  await page.goto('/')
  await expect(page.getByTestId('api-mode')).toHaveText('Upstream API: live')

  const boundary = page.getByRole('alert').filter({ hasText: 'Try again' })
  await expect(boundary.getByRole('heading', { name: "We couldn't load this page" })).toBeVisible()
  // In production builds Next replaces Server Component error messages with a digest.
  await expect(boundary).toContainText('Error reference:')
  await expect(page.getByRole('list', { name: 'Products' })).toHaveCount(0)

  expect(workerRequests).toEqual([]) // the service worker is never registered
})

test('the test-only MSW control endpoint does not exist without MSW', async ({ request }) => {
  const response = await request.post('/api/test/msw', { data: { testId: 'x', scenarios: [{ name: 'payment-declined' }] } })
  expect(response.status()).toBe(404)
})
