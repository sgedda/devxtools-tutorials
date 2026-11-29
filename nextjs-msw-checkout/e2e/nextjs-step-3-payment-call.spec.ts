import { CARD, expect, fillCheckout, test } from './support/fixtures'

/**
 * Step 3 — mock the payment call made from a Server Action.
 *
 * "Pay" runs placeOrder() (src/app/checkout/actions.ts) on the server. It re-reads the
 * cart and shipping quote, charges the card (POST /payments/charges), creates the order
 * (POST /orders) and redirects. All four upstream calls are answered by MSW in Node.
 */
test('pays through the Server Action and lands on the confirmation', { tag: '@clip' }, async ({ page, pace }) => {
  await page.goto('/checkout')
  await fillCheckout(page)
  await expect(page.getByTestId('order-total')).toHaveText('$556.00')
  await pace(500)

  await page.getByRole('button', { name: 'Pay $556.00' }).click()
  // The mocked payment provider takes ~1.1 s, so the pending state is visible.
  await expect(page.getByRole('button', { name: 'Processing payment…' })).toBeDisabled()

  await expect(page).toHaveURL(/\/orders\/NW-10424$/)
  const confirmation = page.getByTestId('order-confirmation')
  await expect(confirmation.getByRole('heading')).toHaveText('Order NW-10424 confirmed')
  await expect(page.getByTestId('confirmation-total')).toHaveText('$556.00')
  await expect(confirmation).toContainText('4 items')
  await expect(confirmation).toContainText(`ch_`)
  await pace(1800)
})

test('the receipt Route Handler reads the same mocked order', async ({ page }) => {
  await page.goto('/checkout')
  await fillCheckout(page)
  await page.getByRole('button', { name: /^Pay / }).click()
  await expect(page).toHaveURL(/\/orders\/NW-10424$/)

  // page.request shares the browser context's cookies, so it hits this test's mock data.
  const receipt = await page.request.get('/orders/NW-10424/receipt')
  expect(receipt.status()).toBe(200)
  const text = await receipt.text()
  expect(text).toContain('Northwind Supply receipt for NW-10424')
  expect(text).toContain('Total charged  $556.00')
  expect(text).toContain(`Payment ch_`)
  expect(CARD).toBeTruthy()
})
