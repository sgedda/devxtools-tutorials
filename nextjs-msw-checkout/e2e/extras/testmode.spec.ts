/**
 * The alternative: Next's EXPERIMENTAL test proxy (`experimental.testProxy: true`).
 *
 * The app runs WITHOUT MSW (`npm run build:testmode`, port 3002). Next sends every
 * server-side fetch made while rendering a request from this test to a proxy in the
 * Playwright worker, and the test's `next.onFetch()` handlers answer it. The fixture also
 * routes the browser's cross-origin fetches through the same handlers.
 *
 * Next's own MSW wrapper (`next/experimental/testmode/playwright/msw`) doesn't work with
 * MSW 3 (see testmode-msw-fixture.spec.ts), so this adapter feeds requests to the same
 * MSW handlers with `getResponse()`.
 */
import { expect, test as base, type NextFixture } from 'next/experimental/testmode/playwright'
import { getResponse, http, HttpResponse } from 'msw'
import { handlers } from '../../src/mocks/handlers'
import { resetScope } from '../../src/mocks/scope'
import { TEST_ID_HEADER } from '../../src/lib/config'

const test = base.extend<{ seen: string[]; mswNext: NextFixture }>({
  seen: async ({}, use) => use([]),
  mswNext: async ({ next, seen }, use, testInfo) => {
    const scope = `testmode-${testInfo.testId}`
    next.onFetch(async (request) => {
      seen.push(`${request.method} ${new URL(request.url).pathname}`)
      // Give the handlers this test's own mock database (they key state by this header).
      const headers = new Headers(request.headers)
      headers.set(TEST_ID_HEADER, scope)
      const response = await getResponse(handlers, new Request(request, { headers }))
      if (!response) return 'abort'
      // Browser fetches are cross-origin; Playwright's route.fulfill still needs CORS.
      const out = new Response(response.body, response)
      out.headers.set('access-control-allow-origin', '*')
      return out
    })
    await use(next)
    resetScope(scope)
  },
})

test('Server Component fetch is answered by the test', async ({ page, mswNext, seen }) => {
  void mswNext
  await page.goto('/')
  await expect(page.getByRole('list', { name: 'Products' }).getByRole('listitem')).toHaveCount(6)
  await expect(page.getByTestId('api-mode')).toHaveText('Upstream API: live') // no MSW in the app
  expect(seen).toContain('GET /catalog/products')
})

test('client-side fetch goes through the same handlers', async ({ page, mswNext, seen }) => {
  void mswNext
  await page.goto('/checkout')
  await page.getByLabel('Postal code').fill('981 31')
  await expect(page.locator('label.option', { hasText: 'Express' })).toContainText('$29.00')
  expect(seen).toContain('GET /shipping/quote')
})

test('Server Action fetches (payment, order) reach the test proxy', async ({ page, mswNext, seen }) => {
  void mswNext
  await page.goto('/checkout')
  await page.getByLabel('Street address').fill('Sveavägen 44')
  await page.getByLabel('Postal code').fill('111 34')
  await expect(page.getByRole('radio', { name: /Standard/ })).toBeChecked()
  await page.getByLabel('Card number').fill('4242 4242 4242 4242')
  await page.getByRole('button', { name: 'Pay $556.00' }).click()

  await expect(page).toHaveURL(/\/orders\/NW-10424$/)
  expect(seen).toEqual(expect.arrayContaining(['POST /payments/charges', 'POST /orders', 'GET /orders/NW-10424']))

  // A Route Handler reached by a browser navigation carries the test headers too.
  seen.length = 0
  await page.goto('/orders/NW-10424/receipt')
  await expect(page.locator('body')).toContainText('Total charged  $556.00')
  expect(seen).toEqual(['GET /orders/NW-10424'])
})

test('per-test override: a handler added in the test wins', async ({ page, mswNext }) => {
  // onFetch handlers run newest first, so this is the testmode version of server.use().
  const declined = http.post('http://127.0.0.1:4010/payments/charges', () =>
    HttpResponse.json({ error: 'card_declined', message: 'The card was declined by the issuing bank.' }, { status: 402 }),
  )
  mswNext.onFetch((request) => getResponse([declined], request))

  await page.goto('/checkout')
  await page.getByLabel('Street address').fill('Sveavägen 44')
  await page.getByLabel('Postal code').fill('111 34')
  await expect(page.getByRole('radio', { name: /Standard/ })).toBeChecked()
  await page.getByLabel('Card number').fill('4242 4242 4242 4242')
  await page.getByRole('button', { name: 'Pay $556.00' }).click()
  await expect(page.getByTestId('checkout-error')).toContainText('HTTP 402 · card_declined')
})

test('Route Handler fetch: page.request bypasses the proxy routing', async ({ page, mswNext, seen }) => {
  void mswNext
  // page.request does NOT go through context.route(), so it carries no Next-Test-* headers.
  // Next then performs the real fetch, which fails with no upstream running.
  const receipt = await page.request.get('/orders/NW-10424/receipt')
  expect(receipt.status()).toBe(502)
  expect(seen).toEqual([])
})
