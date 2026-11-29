/**
 * The upstream commerce API (catalog, carts, shipping, payments, orders).
 * In this sample nothing listens on this address: either MSW answers, or requests fail.
 * NEXT_PUBLIC_ so the browser can call the shipping-quote endpoint directly (Step 2).
 */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:4010'

/** Server side: read at runtime by instrumentation.ts and the API client. */
export const serverMswEnabled = () => process.env.MSW_ENABLED === 'true'

/** Browser side: inlined at build time from MSW_ENABLED (see next.config.ts). */
export const browserMswEnabled = process.env.NEXT_PUBLIC_MSW_ENABLED === 'true'

/** Cookie Playwright sets so server-side handlers know which test a request belongs to. */
export const TEST_ID_COOKIE = 'msw-test-id'
export const TEST_ID_HEADER = 'x-msw-test-id'
