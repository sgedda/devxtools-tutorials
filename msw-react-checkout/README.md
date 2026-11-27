# MSW in a React app: checkout and order management

A Vite + React + TypeScript order-management app for a fictional store, Northwind Supply.
[Mock Service Worker (MSW)](https://mswjs.io) mocks its API in the browser, and
[Playwright](https://playwright.dev) tests every failure mode end to end.

Tested with Node 22.23.5, React 19.3.1, Vite 8.4.0, TypeScript 7.0.2, MSW 3.0.8 and
@playwright/test 1.65.1 (Chromium).

## Run it

```bash
npm install
npx playwright install chromium

npm run dev            # http://localhost:5173, API mocked by MSW
npm run dev:unmocked   # http://localhost:5174, no MSW, so /api/* fails (Step 1)
npm run test:e2e       # the Playwright suite (starts both dev servers itself)
npm run build          # type-check and production build (MSW is not included)
```

Demo sign-in: `maya.chen@northwind.example`, any password of 8 or more characters.

## The five steps

| Step | What it shows | Spec |
| --- | --- | --- |
| 1 | Unmocked baseline: no backend, clean error state with Retry | `e2e/step-1-unmocked-baseline.spec.ts` |
| 2 | Authenticated fetch, `401 token_expired`, token refresh, request replay | `e2e/step-2-auth-expired-session.spec.ts` |
| 3 | Paginated search and status filter with `delay()`, a loading skeleton and an empty state | `e2e/step-3-paginated-search.spec.ts` |
| 4 | `POST /api/checkout` returns `500`; inline recovery keeps the cart and form | `e2e/step-4-checkout-error-recovery.spec.ts` |
| 5 | One test overrides a handler at runtime with `worker.use()` to return `409 out_of_stock` | `e2e/step-5-runtime-override.spec.ts` |

## Project layout

```
src/
  api/client.ts        fetch wrapper: auth header, 401 → refresh → replay, typed ApiError
  api/session.ts       session in localStorage + session events for the UI
  mocks/handlers.ts    the default MSW handlers (the "happy" API plus realistic failures)
  mocks/data.ts        deterministic fixtures: 23 orders, the demo user, stock levels
  mocks/browser.ts     setupWorker(...handlers)
  mocks/bridge.ts      exposes the worker on window.msw for Playwright (dev server only)
  pages/               OrdersPage, CheckoutPage, SignInPage
e2e/
  support/fixtures.ts  test.extend(): `session` option, `pace()`, clip saving
  step-*.spec.ts       one spec per tutorial step
playwright.config.ts   webServer (two dev servers), projects, video settings
scripts/encode-clips.sh  ffmpeg: raw recordings → MP4, WebM and a WebP poster
```

## How the mocks behave

- **Auth.** Access tokens `at_live_*` are valid, `at_expired_*` get `401 token_expired`.
  `POST /api/auth/refresh` swaps a refresh token for new tokens after 1.5 s, or returns `401`
  for a revoked one. Then the app sends you to sign in.
- **Orders.** `GET /api/orders?q=&status=&page=` filters and paginates 23 orders, six per page,
  with `delay(650)` on every response.
- **Checkout.** Card `4000 0000 0000 0119` simulates a payment-provider timeout. The first attempt
  gets a `500`. A retry with the same idempotency key succeeds. Other cards, such as
  `4242 4242 4242 4242`, succeed right away.

## Overriding a handler for one test

The app exposes its running worker on `window.msw`, and only on the dev server. A spec can then
prepend a handler for its own page:

```ts
await page.evaluate((sku) => {
  const { worker, http, HttpResponse } = window.msw!
  worker.use(
    http.post('/api/checkout', async ({ request }) => {
      const body = await request.clone().json()
      if (!body.items.some((item) => item.sku === sku)) return // fall through to the default handler
      return HttpResponse.json({ error: 'out_of_stock', sku, available: 0 }, { status: 409 })
    }),
  )
}, 'NW-HDPHN-02')
```

`worker.use()` never changes `src/mocks/handlers.ts`. Each Playwright test gets a fresh page, so an
override can't leak into the next test.

## Recording the tutorial clips

```bash
npm run record:clips                  # writes ../clips/<step>.mp4, .webm and .webp
CLIP_WIDTH=960 npm run record:clips   # smaller 960x540 encode
```

`RECORD_CLIPS=1` turns on 1280x720 video and a 200 ms `slowMo`, and makes `pace()` wait so viewers
can read the screen. Tests tagged `@clip` save their video to `test-results/clips/`. Then
`scripts/encode-clips.sh` trims the blank first frame and encodes H.264 + VP9 (no audio) plus a
WebP poster. It needs `ffmpeg` on your `PATH`. A normal `npm run test:e2e` run is never slowed down.
