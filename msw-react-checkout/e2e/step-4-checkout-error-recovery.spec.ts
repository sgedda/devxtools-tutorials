import { expect, fillShippingAndPayment, test } from './support/fixtures'

/**
 * Step 4 — a failing mutation.
 *
 * The default POST /api/checkout handler treats the test card ending in 0119 like a
 * payment-provider timeout: the first attempt gets a 500, a retry with the same
 * idempotency key succeeds. The UI must keep the cart and form intact in between.
 */
test('recovers from a 500 at checkout without losing the cart', { tag: '@clip' }, async ({ page, pace }) => {
  await page.goto('/checkout')
  await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible()

  await fillShippingAndPayment(page, '4000 0000 0000 0119')
  await pace(400)

  const placeOrder = page.getByRole('button', { name: /Place order/ })
  await placeOrder.click()
  await expect(page.getByRole('button', { name: 'Placing order…' })).toBeDisabled()

  const banner = page.getByTestId('checkout-error')
  await expect(banner).toContainText("We couldn't confirm your payment")
  await expect(banner).toContainText('HTTP 500 · payment_provider_timeout')

  await test.step('cart and form state survive the error', async () => {
    await expect(page.getByLabel('Street address')).toHaveValue('Sveavägen 44')
    await expect(page.getByLabel('Card number')).toHaveValue('4000 0000 0000 0119')
    await expect(page.getByRole('list', { name: 'Cart' }).getByRole('listitem')).toHaveCount(3)
    await expect(page.getByTestId('order-total')).toHaveText('$568.00')
  })
  await pace(2600)

  await banner.getByRole('button', { name: 'Try again' }).click()
  const confirmation = page.getByTestId('order-confirmation')
  await expect(confirmation.getByRole('heading')).toHaveText(/Order NW-\d+ confirmed/)
  await expect(confirmation).toContainText('4 items · $568.00')
  await pace(1200)
})
