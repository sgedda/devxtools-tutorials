import { expect, test } from './support/fixtures'

/**
 * Step 2 — mock a client-side fetch with the same handlers.
 *
 * ShippingEstimate (a Client Component) calls GET /shipping/quote from the BROWSER.
 * MSW's service worker answers it with the handler from src/mocks/handlers.ts: the same
 * handler the Node server uses when the checkout Server Action asks for the same quote.
 */
test('quotes shipping from the browser through the MSW service worker', { tag: '@clip' }, async ({ page, pace }) => {
  await page.goto('/checkout')
  await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible()
  await expect(page.getByText('Enter a postal code to see delivery options.')).toBeVisible()
  await pace(600)

  const quote = page.waitForResponse((r) => r.url().startsWith('http://127.0.0.1:4010/shipping/quote'))
  await page.getByLabel('Postal code').pressSequentially('111 34', { delay: 60 })
  await expect(page.getByTestId('shipping-loading')).toBeVisible()

  // This request was made by the browser and answered by the service worker, not a server.
  const response = await quote
  expect(response.fromServiceWorker()).toBe(true)
  expect(await response.json()).toMatchObject({ postalCode: '11134' })

  await expect(page.getByRole('radio', { name: /Standard/ })).toBeChecked()
  await expect(page.locator('label.option', { hasText: 'Standard' })).toContainText('Free')
  await expect(page.locator('label.option', { hasText: 'Express' })).toContainText('$19.00')
  await expect(page.getByTestId('order-total')).toHaveText('$556.00')
  await pace(900)

  await test.step('a remote postal code gets different rates from the same handler', async () => {
    await page.getByLabel('Postal code').fill('')
    await page.getByLabel('Postal code').pressSequentially('981 31', { delay: 60 })
    await expect(page.locator('label.option', { hasText: 'Standard' })).toContainText('$9.00')
    await page.getByRole('radio', { name: /Express/ }).check()
    await expect(page.getByTestId('shipping-cost')).toHaveText('$29.00')
    await expect(page.getByTestId('order-total')).toHaveText('$585.00')
  })
  await pace(1500)
})
