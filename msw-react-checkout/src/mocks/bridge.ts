/**
 * Test bridge: exposes the running MSW worker to end-to-end tests.
 *
 * Playwright drives a real browser, so tests can't import the worker directly.
 * Instead the app puts it on `window.msw` (dev server only, never in a production
 * build) and specs call `worker.use(...)` inside `page.evaluate()`.
 *
 * `worker.use()` PREPENDS runtime handlers for the current page only. The default
 * handlers in ./handlers.ts are never mutated, and every Playwright test gets a
 * fresh page, so overrides can't leak between tests.
 */
import { delay, http, HttpResponse } from 'msw'
import type { SetupWorker } from 'msw/browser'

export interface MswBridge {
  worker: SetupWorker
  http: typeof http
  HttpResponse: typeof HttpResponse
  delay: typeof delay
}

declare global {
  interface Window {
    msw?: MswBridge
  }
}

export function exposeMswBridge(worker: SetupWorker): void {
  window.msw = { worker, http, HttpResponse, delay }
}
