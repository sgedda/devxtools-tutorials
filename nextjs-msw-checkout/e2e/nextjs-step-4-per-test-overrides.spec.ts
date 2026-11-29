import { expect, fillCheckout, test } from './support/fixtures'

/**
 * Step 4 — per-test overrides: payment failure, slow response, error boundary.
 *
 * `mockApi.use()` registers a named scenario for THIS test only (keyed by the test id
 * cookie). Tests running in parallel against the same Next.js server are unaffected,
 * and the fixture resets the scenario after the test.
 */
test('a declined card shows inline recovery and the retry succeeds', { tag: '@clip' }, async ({ page, mockApi, pace }) => {
  await mockApi.use({ name: 'payment-declined', times: 1 })

  await page.goto('/checkout')
  await fillCheckout(page)
  await page.getByRole('button', { name: 'Pay $556.00' }).click()

  const banner = page.getByTestId('checkout-error')
  await expect(banner).toContainText('Your card was declined')
  await expect(banner).toContainText('HTTP 402 · card_declined')

  // The failed Server Action didn't wipe the form.
  await expect(page.getByLabel('Street address')).toHaveValue('Sveavägen 44')
  await expect(page.getByLabel('Postal code')).toHaveValue('111 34')
  await expect(page.getByLabel('Card number')).toHaveValue('4242 4242 4242 4242')
  await pace(2400)

  // The scenario was registered with times: 1, so the retry reaches the default handler.
  await banner.getByRole('button', { name: 'Try again' }).click()
  await expect(page).toHaveURL(/\/orders\/NW-10424$/)
  await expect(page.getByTestId('order-confirmation')).toContainText('Order NW-10424 confirmed')
  await pace(1500)
})

test('a slow payment provider keeps the pending state up', async ({ page, mockApi }) => {
  await mockApi.use({ name: 'payment-slow', delayMs: 3000 })

  await page.goto('/checkout')
  await fillCheckout(page)
  const started = Date.now()
  await page.getByRole('button', { name: /^Pay / }).click()

  const pending = page.getByRole('button', { name: 'Processing payment…' })
  await expect(pending).toBeDisabled()
  await page.waitForTimeout(2000)
  await expect(pending).toBeDisabled()

  await expect(page).toHaveURL(/\/orders\/NW-\d+$/, { timeout: 10_000 })
  expect(Date.now() - started).toBeGreaterThan(3000)
})

test('a 500 from the payment provider can be retried', async ({ page, mockApi }) => {
  await mockApi.use({ name: 'payment-error', times: 1 })

  await page.goto('/checkout')
  await fillCheckout(page)
  await page.getByRole('button', { name: /^Pay / }).click()

  const banner = page.getByTestId('checkout-error')
  await expect(banner).toContainText("We couldn't place your order")
  await expect(banner).toContainText('HTTP 500 · payment_provider_unavailable')
  await banner.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByTestId('order-confirmation')).toBeVisible()
})

test('an upstream outage shows the error boundary, and retry recovers', async ({ page, mockApi }) => {
  await mockApi.use({ name: 'catalog-down', times: 1 })

  await page.goto('/')
  // (Next also renders an empty role=alert route announcer, so narrow it down.)
  const boundary = page.getByRole('alert').filter({ hasText: 'Try again' })
  await expect(boundary.getByRole('heading', { name: "We couldn't load this page" })).toBeVisible()
  await expect(boundary).toContainText('Error reference:')

  // error.tsx's retry() re-renders the segment on the server; the scenario is used up.
  await boundary.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('list', { name: 'Products' }).getByRole('listitem')).toHaveCount(6)
})

test('an item selling out between cart and order is reported', async ({ page, mockApi }) => {
  await mockApi.use({ name: 'out-of-stock', sku: 'NW-HDPHN-02' })

  await page.goto('/checkout')
  await fillCheckout(page)
  await page.getByRole('button', { name: /^Pay / }).click()

  const banner = page.getByTestId('checkout-error')
  await expect(banner).toContainText('HTTP 409 · out_of_stock')
  await expect(banner.getByRole('button', { name: 'Try again' })).toHaveCount(0)
})
