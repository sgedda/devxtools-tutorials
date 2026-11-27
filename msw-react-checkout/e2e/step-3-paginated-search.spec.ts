import { expect, test } from './support/fixtures'

/**
 * Step 3 — search, filter and pagination against GET /api/orders?q=&status=&page=.
 *
 * The handler adds `delay(650)`, so every request shows the loading skeleton,
 * just like a real network would.
 */
test('searches, filters and paginates orders with loading and empty states', { tag: '@clip' }, async ({ page, pace }) => {
  const skeleton = page.getByTestId('skeleton-row').first()
  const summary = page.getByTestId('results-summary')
  const statusBadges = page.locator('tbody .badge')

  await page.goto('/orders')
  await expect(skeleton).toBeVisible()
  await expect(summary).toHaveText('Showing 1–6 of 23 orders')
  await pace(600)

  await test.step('paginate', async () => {
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(skeleton).toBeVisible()
    await expect(summary).toHaveText('Showing 7–12 of 23 orders')
    await expect(page).toHaveURL(/page=2/)
  })
  await pace(500)

  await test.step('filter by status (resets to page 1)', async () => {
    await page.getByLabel('Filter by status').selectOption('shipped')
    await expect(summary).toHaveText('Showing 1–6 of 7 orders')
    await expect(statusBadges).toHaveText(Array(6).fill('Shipped'))
  })
  await pace(500)

  await test.step('search within the filtered results', async () => {
    await page.getByLabel('Search orders').pressSequentially('Elin', { delay: 80 })
    await expect(summary).toHaveText('Showing 1–1 of 1 order')
    await expect(page.getByRole('row', { name: /Elin Lindqvist/ })).toBeVisible()
  })
  await pace(500)

  await test.step('no matches shows the empty state', async () => {
    await page.getByLabel('Search orders').fill('acme')
    const empty = page.getByTestId('orders-empty')
    await expect(empty).toContainText('No orders match your filters')
    await pace(800)
    await empty.getByRole('button', { name: 'Clear filters' }).click()
    await expect(summary).toHaveText('Showing 1–6 of 23 orders')
  })
  await pace(600)
})
