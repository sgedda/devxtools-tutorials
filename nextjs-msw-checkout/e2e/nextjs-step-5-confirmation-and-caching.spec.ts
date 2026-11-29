import { expect, fillCheckout, test } from './support/fixtures'

/**
 * Step 5 — verify the order confirmation and that caching doesn't hide the mock's state.
 *
 * The /orders handler is stateful: an order really reduces stock in this test's copy of
 * the mock backend. The catalog fetch uses `cache: 'no-store'`, so going back to the
 * catalog must show the new stock. (FINDINGS.md shows what happens with `revalidate`.)
 */
test('confirmation shows the order, and the catalog reflects the new stock', { tag: '@clip' }, async ({ page, pace }) => {
  const stockOf = (name: string) =>
    page.getByRole('list', { name: 'Products' }).getByRole('listitem').filter({ hasText: name }).getByTestId('stock')

  await page.goto('/')
  await expect(stockOf('Noise-cancelling headphones')).toHaveText('5 in stock')
  await expect(stockOf('USB-C dock, 11-in-1')).toHaveText('30 in stock')
  await pace(800)

  await page.getByRole('link', { name: 'Checkout' }).click()
  await fillCheckout(page)
  await page.getByRole('button', { name: 'Pay $556.00' }).click()

  const confirmation = page.getByTestId('order-confirmation')
  await expect(confirmation.getByRole('heading')).toHaveText('Order NW-10424 confirmed')
  const items = page.getByRole('list', { name: 'Ordered items' }).getByRole('listitem')
  await expect(items).toHaveText([/Mechanical keyboard × 1\s*\$129\.00/, /Noise-cancelling headphones × 1\s*\$249\.00/, /USB-C dock, 11-in-1 × 2\s*\$178\.00/])
  await expect(confirmation).toContainText('Standard shipping to Sveavägen 44, 11134')
  await pace(1500)

  await confirmation.getByRole('link', { name: 'Back to catalog' }).click()
  await expect(stockOf('Noise-cancelling headphones')).toHaveText('4 in stock')
  await expect(stockOf('USB-C dock, 11-in-1')).toHaveText('28 in stock')
  await expect(stockOf('Mechanical keyboard')).toHaveText('11 in stock')
  await pace(1600)
})

test('reloading the confirmation reads the same order again', async ({ page }) => {
  await page.goto('/checkout')
  await fillCheckout(page)
  await page.getByRole('button', { name: /^Pay / }).click()
  await expect(page).toHaveURL(/\/orders\/NW-10424$/)

  await page.reload()
  await expect(page.getByTestId('order-confirmation')).toContainText('Order NW-10424 confirmed')
  await expect(page.getByTestId('confirmation-total')).toHaveText('$556.00')
})

test('an unknown order id is a 404 from the mock, not a stale page', async ({ page }) => {
  const response = await page.request.get('/orders/NW-99999/receipt')
  expect(response.status()).toBe(404)
})
