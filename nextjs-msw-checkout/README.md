# Testing a Next.js App Router checkout with MSW and Playwright

A Next.js 16 App Router checkout for a fictional store, Northwind Supply. Server Components,
a Server Action and a Route Handler call an upstream commerce API **on the server**, and
one Client Component calls it **from the browser**. [Mock Service Worker (MSW)](https://mswjs.io)
answers both sides with **one set of handlers**, and [Playwright](https://playwright.dev) tests
every step end to end, including per-test failures, against a production build.

Companion code for the guide
[devxtools.dev/guides/msw-nextjs-playwright-tutorial](https://devxtools.dev/guides/msw-nextjs-playwright-tutorial/).
Start with [MSW in a React app](../msw-react-checkout) if you haven't used MSW before.

Tested with Node 22.23.5, Next.js 16.4.6 (Turbopack), React 19.3.1, TypeScript 6.0.3,
MSW 3.0.8, @playwright/test 1.65.1 (Chromium) and ESLint 10.16.0. What we verified on these
versions, with evidence, is in [FINDINGS.md](./FINDINGS.md).

## Run it

```bash
npm install
npx playwright install chromium

npm run dev            # http://localhost:3000, API mocked by MSW (Node + browser)
npm run test:e2e       # builds and starts three servers, then runs every spec
npm run typecheck      # next typegen && tsc --noEmit
npm run lint
```

### Mocked vs unmocked

| Mode | Command | What answers `http://127.0.0.1:4010` |
| --- | --- | --- |
| Mocked, dev | `npm run dev` | MSW: `setupServer` in the Next.js process, `setupWorker` in the browser |
| Mocked, production build | `npm run build:mocked && npm run start:mocked` (:3000) | same |
| Unmocked | `npm run build:unmocked && npm run start:unmocked` (:3001) or `npm run dev:unmocked` | a real API, if you run one. With nothing there you get the error boundary |
| Next test proxy | `npm run build:testmode && npm run start:testmode` (:3003) | the Playwright test, through Next's experimental `testProxy` |

Mocking is switched by one environment variable, `MSW_ENABLED=true`, read in
`src/instrumentation.ts` (server) and inlined as `NEXT_PUBLIC_MSW_ENABLED` for the browser.
Without it MSW is never loaded and the test control endpoint `/api/test/msw` returns 404.
To run against a real API, set `NEXT_PUBLIC_API_URL` (default `http://127.0.0.1:4010`).

## The five steps

| Step | What it shows | Spec |
| --- | --- | --- |
| 1 | A **Server Component** fetch (`GET /catalog/products`) answered by MSW in Node; the streamed skeleton, then the products. The browser makes no API request | `e2e/nextjs-step-1-server-component-fetch.spec.ts` |
| 2 | A **client-side** fetch (`GET /shipping/quote`) answered by the service worker with the same handler; `response.fromServiceWorker()` proves it | `e2e/nextjs-step-2-client-side-fetch.spec.ts` |
| 3 | The **Server Action** charges the card (`POST /payments/charges`), creates the order and redirects; the receipt **Route Handler** reads the same mocked order | `e2e/nextjs-step-3-payment-call.spec.ts` |
| 4 | **Per-test overrides**: declined card with inline retry, slow provider, `500` + retry, upstream outage → `error.tsx` → retry, sold-out item | `e2e/nextjs-step-4-per-test-overrides.spec.ts` |
| 5 | The **confirmation** page, then the catalog shows the reduced stock: the stateful mock and `cache: 'no-store'` keep caching from hiding it | `e2e/nextjs-step-5-confirmation-and-caching.spec.ts` |

Extras, each in its own Playwright project:

| Spec | What it proves |
| --- | --- |
| `e2e/extras/unmocked-baseline.spec.ts` | Without MSW the app fails honestly (error boundary) and the control endpoint doesn't exist |
| `e2e/extras/isolation.spec.ts` | A global `server.use()` and a shared mock database leak between concurrent tests; the per-test scope doesn't |
| `e2e/extras/testmode.spec.ts` | The same handlers through Next's experimental test proxy (Server Component, client fetch, Server Action, Route Handler, per-test override) |
| `e2e/extras/testmode-msw-fixture.spec.ts` | Canary: Next's built-in `testmode/playwright/msw` wrapper doesn't load with MSW 3 |

## How it fits together

```
src/
  instrumentation.ts        register(): starts MSW's Node server when MSW_ENABLED=true
  lib/api.ts                server-only fetch client; forwards the test id; no-store by default
  mocks/handlers.ts         ONE set of handlers, used by Node and the browser
  mocks/node.ts             setupServer + a dev-only self-heal after hot reloads
  mocks/browser.ts          setupWorker; started by mocks/browser-ready.ts before client fetches
  mocks/scope.ts            per-test mock database and overrides, keyed by test id
  mocks/scenarios.ts        named overrides: payment-declined, payment-error, payment-slow, …
  app/page.tsx              Step 1: Server Component catalog (+ loading.tsx, error.tsx)
  app/checkout/…            Step 2: ShippingEstimate (client); Step 3: actions.ts (Server Action)
  app/orders/[id]/…         Step 5: confirmation page and receipt/route.ts (Route Handler)
  app/api/test/msw/route.ts TEST-ONLY control endpoint (404 unless MSW_ENABLED=true)
e2e/
  support/fixtures.ts       mockApi (per-test overrides), pace(), clip saving
playwright.config.ts        three webServers (mocked, unmocked, testmode) and four projects
scripts/encode-clips.sh     ffmpeg: raw recordings → MP4, WebM and a WebP poster
```

### Why the tests run against `next build && next start`

The config starts production servers, not `next dev`. Tests then see the caching you ship
(data cache, prerendered shells, router cache), there is no on-demand compilation (on a cold
`next dev --webpack` the first Server Action compiles mid-test and assertions time out; see
FINDINGS.md), and no hot reload can reset MSW's fetch patch mid-run. The cost is a ~5 s
build per server before the run. While writing tests, start `npm run dev` yourself: Playwright
reuses whatever is on :3000 (`reuseExistingServer`, local runs only).

### Per-test overrides

MSW runs **inside the Next.js server**, so a Playwright test can't call `server.use()` on it, and
every worker shares that one server. So:

1. The `mockApi` fixture gives each test an id and sets it as the `msw-test-id` cookie.
2. `apiFetch()` forwards it to the upstream API as `x-msw-test-id` (only when MSW is on).
3. The handlers keep a separate seeded database and override list per id (`src/mocks/scope.ts`).
4. `mockApi.use({ name: 'payment-declined', times: 1 })` registers an override for that id
   through `POST /api/test/msw`; the fixture deletes the scope after the test.

```ts
test('a declined card shows inline recovery', async ({ page, mockApi }) => {
  await mockApi.use({ name: 'payment-declined', times: 1 })
  await page.goto('/checkout')
  // …
})
```

Trade-offs: overrides are **named scenarios** defined in the app's mock code, not arbitrary
handlers written in the test (a test can't ship a function into the server). In exchange,
tests are fully parallel against one server, state never leaks between them, and the same
scenarios work in `next dev` and in a production build. The alternative, Next's experimental
test proxy, lets each test write handlers inline and isolates by test automatically, but it
needs a separate build with an experimental flag and its MSW integration is broken on MSW 3.
See `e2e/extras/testmode.spec.ts` and FINDINGS.md §1 and §4.

## Gotchas

- **Server-side fetches never reach the service worker.** Mock Server Components, Server
  Actions and Route Handlers with `setupServer` in `instrumentation.ts`; the browser worker
  only sees Client Component fetches.
- **`next dev` hot reloads remove MSW's fetch patch.** Edit any server file and Next restores
  the `fetch` it saw before `instrumentation.ts` ran. `ensureMockServer()` in
  `src/mocks/node.ts` re-applies it and reloads edited handlers (dev only).
- **Turbopack dev can't evaluate a bundled `msw/node`** in a page chunk: keep
  `serverExternalPackages: ['msw']`. **Webpack builds** need `msw/browser` aliased away on the
  server (`next.config.ts`).
- **Cached fetches hide mock state.** A `revalidate`/`force-cache` fetch keeps serving the old
  response after a mutation, and `.next/cache/fetch-cache` survives restarts. Use
  `cache: 'no-store'` for data a test changes, and make test ids unique per run.
- **A global `server.use()` leaks across parallel tests**, and `resetHandlers()` from one test
  wipes another test's override. Scope overrides per test.
- **`page.request` skips `context.route()`**, so with the test proxy it carries no test headers.
- **`load` fires after streaming finishes.** To assert a `loading.tsx` skeleton, navigate with
  `waitUntil: 'commit'`.
- **Next renders an empty `role="alert"` route announcer.** Filter `getByRole('alert')`.
- **React 19 resets a `<form action>` after the action**, even when it fails. The checkout
  submits manually inside `startTransition` and uses controlled inputs to keep what was typed.
- **`error.tsx` gets `retry`, not `reset`, in Next 16.**
- **TypeScript 7 isn't usable yet** with this stack: `tsc` 7.0.2 doesn't see Next's generated
  `PageProps`/`RouteContext` globals and typescript-eslint rejects it. Pinned to 6.0.3.
- **Route types are generated.** Run `next typegen` (or a build) before `tsc`.

## Recording the clips

```bash
npm run record:clips   # RECORD_CLIPS=1, one worker, only @clip tests, then encode
```

`pace()` and `slowMo` only slow things down while recording. Clips go to `../clips-nextjs/`
(not committed): `<slug>.mp4` (H.264, yuv420p, faststart), `<slug>.webm` (VP9) and
`<slug>.webp` (poster), 1280x720, no audio.

## License

MIT
