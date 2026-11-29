import { expect, test } from '@playwright/test'
import * as msw from 'msw'

/**
 * Canary: Next 16.4.6's built-in MSW wrapper for testmode targets MSW 1/2 internals.
 * If either assertion starts failing, Next (or MSW) fixed it and the adapter in
 * testmode.spec.ts can be replaced by `next/experimental/testmode/playwright/msw`.
 */
test('next/experimental/testmode/playwright/msw does not load with MSW 3', async () => {
  // It requires `strict-event-emitter`, which MSW 3 no longer depends on…
  await expect(import('next/experimental/testmode/playwright/msw.js')).rejects.toThrow(/strict-event-emitter/)
  // …and it calls msw.handleRequest(), which MSW 3 no longer exports.
  expect('handleRequest' in msw).toBe(false)
})
