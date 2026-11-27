import { expect, test } from './support/fixtures'

/**
 * Step 1 — the baseline, before any mocking.
 *
 * This server runs with VITE_ENABLE_MSW=false, so /api/orders is proxied to a
 * backend on :4010 that isn't running. The app must fail cleanly and offer a retry.
 */
test.use({ baseURL: 'http://localhost:5174' })

test('shows a clear, retryable error when the orders API is unreachable', { tag: '@clip' }, async ({ page, pace }) => {
  // Real network traffic (no service worker), so Playwright can observe the failed response.
  const firstResponse = page.waitForResponse('**/api/orders?*')
  await page.goto('/orders')

  expect((await firstResponse).status()).toBeGreaterThanOrEqual(500)
  await expect(page.getByText('API: live backend')).toBeVisible()

  const error = page.getByRole('alert')
  await expect(error.getByRole('heading', { name: "Can't reach the orders API" })).toBeVisible()
  await expect(error).toContainText('attempt 1')
  await expect(page.getByRole('table')).toHaveCount(0)
  await pace(2600)

  await test.step('retry hits the network again and fails the same way', async () => {
    const retryResponse = page.waitForResponse('**/api/orders?*')
    await error.getByRole('button', { name: 'Retry' }).click()
    expect((await retryResponse).status()).toBeGreaterThanOrEqual(500)
    await expect(error).toContainText('attempt 2')
  })
  await pace(1800)
})
