import { expect, test as base, type Browser, type Page } from '@playwright/test'
import { TEST_ID_COOKIE } from '../../src/lib/config'
import { fillCheckout } from '../support/fixtures'

/**
 * Why the fixture keys mock state by test id.
 *
 * One `next start` process serves every Playwright worker, so its MSW server, handlers
 * and in-memory mock database are shared. Each test below opens two browser contexts,
 * A and B, standing in for two tests running at the same time in two workers.
 *
 * The "leak" tests use the naive patterns and assert that B IS affected by A.
 * The "isolated" tests use the fixture's pattern and assert that B is not.
 */
const test = base.extend<{ twoWorkers: { a: Page; b: Page; ids: [string, string] } }>({
  twoWorkers: async ({ browser, baseURL }, use, testInfo) => {
    const ids: [string, string] = [`${testInfo.testId}-A`, `${testInfo.testId}-B`]
    const open = async (browser: Browser, id: string | null) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
      if (id) await context.addCookies([{ name: TEST_ID_COOKIE, value: id, url: baseURL! }])
      return context.newPage()
    }
    const isolated = testInfo.title.startsWith('isolated')
    const a = await open(browser, isolated ? ids[0] : null)
    const b = await open(browser, isolated ? ids[1] : null)
    await use({ a, b, ids })
    await Promise.all([a.context().close(), b.context().close()])
  },
})

// These tests deliberately share global state, so they must not overlap each other.
test.describe.configure({ mode: 'serial' })

test.afterEach(async ({ request }) => {
  await request.delete('/api/test/msw?scope=global') // server.resetHandlers()
  await request.delete('/api/test/msw?testId=default') // the shared mock database
})

async function pay(page: Page) {
  await page.goto('/checkout')
  await fillCheckout(page)
  await page.getByRole('button', { name: /^Pay / }).click()
}

test('leak: a global server.use() override in test A breaks test B', async ({ twoWorkers: { b }, request }) => {
  // Test A only wanted ITS payment to be declined…
  const res = await request.post('/api/test/msw', {
    data: { scope: 'global', scenarios: [{ name: 'payment-declined' }] },
  })
  expect(res.ok()).toBe(true)

  // …but test B, which registered nothing, is declined too.
  await pay(b)
  await expect(b.getByTestId('checkout-error')).toContainText('HTTP 402 · card_declined')
})

test('isolated: a per-test override in test A does not touch test B', async ({ twoWorkers: { a, b, ids }, request }) => {
  const res = await request.post('/api/test/msw', {
    data: { testId: ids[0], scenarios: [{ name: 'payment-declined' }] },
  })
  expect(res.ok()).toBe(true)

  await Promise.all([pay(a), pay(b)])
  await expect(a.getByTestId('checkout-error')).toContainText('HTTP 402 · card_declined')
  await expect(b).toHaveURL(/\/orders\/NW-10424$/)
})

test('leak: a shared mock database lets test A change what test B sees', async ({ twoWorkers: { a, b } }) => {
  await pay(a)
  await expect(a).toHaveURL(/\/orders\/NW-10424$/)

  // B expects the seeded catalog, but A's order already took a pair of headphones,
  // and B's order number is no longer the first one.
  await b.goto('/')
  await expect(b.getByRole('listitem').filter({ hasText: 'Noise-cancelling headphones' }).getByTestId('stock')).toHaveText('4 in stock')
  await pay(b)
  await expect(b).toHaveURL(/\/orders\/NW-10425$/)
})

test('isolated: each test id gets its own seeded mock database', async ({ twoWorkers: { a, b } }) => {
  await pay(a)
  await expect(a).toHaveURL(/\/orders\/NW-10424$/)

  await b.goto('/')
  await expect(b.getByRole('listitem').filter({ hasText: 'Noise-cancelling headphones' }).getByTestId('stock')).toHaveText('5 in stock')
  await pay(b)
  await expect(b).toHaveURL(/\/orders\/NW-10424$/)
})
