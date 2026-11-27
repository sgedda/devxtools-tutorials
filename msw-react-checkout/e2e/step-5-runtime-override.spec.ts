import type { CheckoutRequest } from '../src/api/types'
import { expect, fillShippingAndPayment, test, waitForMockWorker } from './support/fixtures'

/**
 * Step 5 — override one handler for one test with `worker.use()`.
 *
 * The default handlers say everything is in stock. This test prepends a runtime
 * handler that answers 409 out_of_stock for one SKU. It lives only in this page:
 * src/mocks/handlers.ts is untouched and the next test starts clean.
 */
const SOLD_OUT_SKU = 'NW-HDPHN-02'

test('shows out-of-stock recovery when checkout returns 409 for one SKU', { tag: '@clip' }, async ({ page, pace }) => {
  await page.goto('/checkout')
  await waitForMockWorker(page)

  // This callback runs in the browser, where the app exposed the worker on window.msw.
  await page.evaluate((sku) => {
    const { worker, http, HttpResponse } = window.msw!
    worker.use(
      http.post('/api/checkout', async ({ request }) => {
        const body = (await request.clone().json()) as CheckoutRequest
        // No sold-out item in this cart? Return nothing and MSW falls through to the default handler.
        if (!body.items.some((item) => item.sku === sku)) return
        return HttpResponse.json(
          { error: 'out_of_stock', message: 'An item in your cart is no longer available.', sku, available: 0 },
          { status: 409 },
        )
      }),
    )
  }, SOLD_OUT_SKU)

  await fillShippingAndPayment(page, '4242 4242 4242 4242')
  await page.getByRole('button', { name: /Place order/ }).click()

  const banner = page.getByTestId('out-of-stock')
  await expect(banner).toContainText('Noise-cancelling headphones just sold out')
  const soldOutLine = page.getByRole('listitem').filter({ hasText: SOLD_OUT_SKU })
  await expect(soldOutLine).toContainText('Out of stock')
  await expect(page.getByRole('button', { name: /Place order/ })).toBeDisabled()
  await pace(2400)

  await banner.getByRole('button', { name: 'Remove item' }).click()
  await expect(soldOutLine).toHaveCount(0)
  await expect(page.getByTestId('order-total')).toHaveText('$319.00')
  await pace(1000)

  // The cart no longer contains the SKU, so this request falls through to the default handler.
  await page.getByRole('button', { name: 'Place order · $319.00' }).click()
  const confirmation = page.getByTestId('order-confirmation')
  await expect(confirmation.getByRole('heading')).toHaveText(/Order NW-\d+ confirmed/)
  await expect(confirmation).toContainText('3 items · $319.00')
  await pace(400)
})
