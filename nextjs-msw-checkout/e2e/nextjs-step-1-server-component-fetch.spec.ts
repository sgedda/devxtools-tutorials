import { expect, test } from './support/fixtures'

/**
 * Step 1 — mock a Server Component fetch.
 *
 * The catalog page (src/app/page.tsx) fetches GET /catalog/products on the SERVER.
 * MSW's Node server, started in src/instrumentation.ts, answers it. The browser never
 * sees that request, which is exactly why the browser service worker can't mock it.
 */
test('renders the catalog from a mocked server-side fetch', { tag: '@clip' }, async ({ page, pace }) => {
  const browserApiCalls: string[] = []
  page.on('request', (request) => {
    if (request.url().startsWith('http://127.0.0.1:4010')) browserApiCalls.push(request.url())
  })

  // Don't wait for `load`: by then the streamed catalog has replaced the skeleton.
  await page.goto('/', { waitUntil: 'commit' })

  // loading.tsx streams first while the mocked upstream takes ~700 ms.
  await expect(page.getByTestId('product-skeleton').first()).toBeVisible()

  const products = page.getByRole('list', { name: 'Products' }).getByRole('listitem')
  await expect(products).toHaveCount(6)
  await expect(page.getByText('6 products · rendered on the server')).toBeVisible()

  const keyboard = products.filter({ hasText: 'Mechanical keyboard' })
  await expect(keyboard.getByTestId('stock')).toHaveText('12 in stock')
  await expect(keyboard).toContainText('$129.00')
  await expect(products.filter({ hasText: 'Noise-cancelling headphones' }).getByTestId('stock')).toHaveText('5 in stock')
  await pace(1800)
  await keyboard.hover()
  await pace(1200)

  // The data came from the server render: the browser made no request to the upstream API.
  expect(browserApiCalls).toEqual([])
  await expect(page.getByTestId('api-mode')).toHaveText('Upstream API: MSW (Node + browser)')
  await products.filter({ hasText: 'Noise-cancelling headphones' }).hover()
  await pace(1800)
})
