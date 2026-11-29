# Findings: MSW + Next.js App Router + Playwright

Verified on 29 Nov 2026 in this sample, on these exact versions: Node 22.23.5, npm 10.9.9,
**Next.js 16.4.6**, React 19.3.1, **MSW 3.0.8**, **@playwright/test 1.65.1** (Chromium),
TypeScript 6.0.3, ESLint 10.16.0 / eslint-config-next 16.4.6. Linux x64.

Every claim below comes with the command or test that shows it. "From source" marks the few
points read from Next's code rather than run.

| # | Question | Short answer |
| --- | --- | --- |
| 1 | Does `instrumentation.ts` + `setupServer` intercept Server Actions? | **Yes**, in `next start` and `next dev`, Turbopack and webpack. The test proxy also sees them. Next's own testmode MSW wrapper does **not** work with MSW 3 |
| 2 | Turbopack vs webpack, HMR | Both work once configured. Each needs one config line. In `next dev`, **any server edit silently removes MSW's patch** and handler edits never apply; no double registration. Fixed with a dev-only self-heal |
| 3 | State leaking between parallel workers | **Yes** with a global `server.use()` or one shared mock DB: 7 of 12 tests fail at 4 workers. Per-test scope: 36/36 |
| 4 | Is `testProxy` still experimental? | **Yes.** `experimental.testProxy`, imported from `next/experimental/testmode/playwright`, not in the bundled docs |
| 5 | Can Next's caching hide mocks? | **Yes**: a `revalidate` fetch serves stale stock after an order, and the cache survives restarts. `cache: 'no-store'` fixes it; prerendered shells and the router cache didn't hide anything |

---

## 1. Server Actions and the two interception routes

### 1a. Global MSW server (`src/instrumentation.ts` → `setupServer`)

`register()` starts `setupServer(...handlers)` when `MSW_ENABLED=true`. `onUnhandledFrame`
**errors** on any request to the upstream API that no handler matches. So a test that passes
with no upstream running is proof that MSW answered every server-side call.

- `e2e/nextjs-step-3-payment-call.spec.ts` › *pays through the Server Action…*: the
  `placeOrder` Server Action calls `GET /carts/current`, `GET /shipping/quote`,
  `POST /payments/charges` and `POST /orders`, then redirects to `/orders/NW-10424`.
  **Passes** on:

  | Server | Command | Result |
  | --- | --- | --- |
  | `next start`, Turbopack build | `npx playwright test` (CI=1) | 24/24 passed (all projects) |
  | `next start`, Turbopack build, 4 workers × 3 repeats | `npx playwright test --project=mocked --workers=4 --repeat-each=3` | 36/36 passed |
  | `next start`, webpack build | `NEXT_DIST_DIR=.next-webpack next build --webpack`, start, run `mocked` | 12/12 passed |
  | `next dev` (Turbopack) | `MSW_ENABLED=true next dev`, run `mocked` twice | 12/12, 12/12 |
  | `next dev --webpack` | same, `--webpack` | warm 12/12 (cold: see §2) |

- Step 4 also overrides Server Action calls per test (`402`, `500`, a 3 s delay, `409`), so
  the Node handlers really are in the request path for actions.
- Route Handlers are covered too: `the receipt Route Handler reads the same mocked order`
  (`GET /orders/NW-10424/receipt` → "Total charged  $556.00").

### 1b. Next's experimental test proxy (`experimental.testProxy`)

The app runs **without** MSW (`npm run build:testmode`). Next forwards each server-side
`fetch` made while handling a request that carries the `Next-Test-Proxy-Port`/`Next-Test-Data`
headers to a proxy in the Playwright worker. The `next` fixture adds those headers to every
page request through `context.route()`.

`e2e/extras/testmode.spec.ts`, 6/6 passed:

| Test | Evidence |
| --- | --- |
| Server Component fetch | catalog renders; `seen` contains `GET /catalog/products` |
| Client-side fetch | the fixture routes cross-origin browser fetches through the same `onFetch` handlers; Express shows $29.00; `seen` contains `GET /shipping/quote` |
| **Server Action** | `seen` ⊇ `POST /payments/charges`, `POST /orders`, `GET /orders/NW-10424`; lands on the confirmation |
| Route Handler via navigation | `page.goto('/orders/NW-10424/receipt')` → `seen` = `['GET /orders/NW-10424']` |
| Per-test override | `mswNext.onFetch(req => getResponse([declined], req))` registered in the test wins (handlers run newest first) → `HTTP 402 · card_declined` |
| Route Handler via `page.request` | **not** proxied: `page.request` bypasses `context.route()`, carries no test headers, Next does the real fetch → `502`, `seen` = `[]` |

**Next's built-in MSW wrapper is broken on MSW 3.** `next/experimental/testmode/playwright/msw`
(Next 16.4.6) does `require("strict-event-emitter")`, which MSW 3 no longer depends on, and calls
`msw.handleRequest()`, which MSW 3 no longer exports:

```text
$ node -e "console.log(typeof require('msw').handleRequest)"
undefined
$ node -e "require.resolve('strict-event-emitter')"   → Cannot find module
```

`e2e/extras/testmode-msw-fixture.spec.ts` asserts both, as a canary. The working route is the
adapter in `testmode.spec.ts`: base `next.onFetch()` + MSW's public `getResponse(handlers, request)`.

## 2. Turbopack vs webpack, and HMR

### Builds

| | Command | Result |
| --- | --- | --- |
| Turbopack (default) | `MSW_ENABLED=true next build` | ✓ "Compiled successfully in 1649ms", 5.2 s wall |
| webpack | `MSW_ENABLED=true NEXT_DIST_DIR=.next-webpack next build --webpack` | ✓ "Compiled successfully in 3.5s" (13.6 s wall on an earlier run) |

Two bundler-specific problems, one per bundler:

- **webpack build fails** without help: `Module not found: Package path ./browser is not exported
  from package …/msw`. Webpack resolves the browser-only `import('./browser')` →
  `msw/browser` for the **server** bundle of the Client Component too, and MSW's exports map
  `./browser` to `null` under the `node` condition. Turbopack doesn't hit this. **Fix:** alias
  `msw/browser` to `false` for server compilations in `next.config.ts`. A custom `webpack`
  hook then makes Next 16's default Turbopack build refuse to run ("This build is using
  Turbopack, with a `webpack` config and no `turbopack` config"), so the config adds
  `turbopack: {}`.
- **Turbopack dev fails to evaluate a bundled `msw/node`** in a page's SSR chunk:
  `TypeError: The "path" argument must be of type string or an instance of Buffer or URL.
  Received an instance of URL` at `import { setupServer } from 'msw/node'`. **Fix:**
  `serverExternalPackages: ['msw']`, so Node loads MSW from `node_modules`.

### Test suites per bundler

| Server | Result |
| --- | --- |
| `next start` (Turbopack build) | 12/12 |
| `next start` (webpack build) | 12/12 |
| `next dev` (Turbopack), cold and warm | 12/12 and 12/12 |
| `next dev --webpack`, cold | 9/12, 8/12 and 11/12 on three cold starts: first-hit compilation of `/checkout` and the Server Action pushed assertions past 5 s |
| `next dev --webpack`, warm | 12/12 |

That's why `playwright.config.ts` uses `next build && next start`.

### HMR: handlers lost, handlers stale, no double registration

Script: `hmr-experiment.sh` (outside the repo). It starts `next dev`, requests `/` with a fresh test-id cookie after each edit, and counts `$129.00`/`$139.00`/`EDITED`/"Could not reach":
edit `app/page.tsx` → edit `mocks/handlers.ts` (append " EDITED" to product names) →
edit `mocks/db.ts` (keyboard $129 → $139) → edit `instrumentation.ts` → restore all.

Without the fix (`MSW_DEV_SELF_HEAL=false`), **both bundlers**:

```text
1 warm:                      2 $129.00
3 after page.tsx edit:       3 Could not reach      ← MSW gone, real fetch to :4010 fails
4 after handlers.ts edit:    3 Could not reach
…
7 after restoring files:     3 Could not reach      ← stays broken until restart
[msw] log: one "Node server intercepting" line, nothing else
```

In an earlier Turbopack run that edited **only** `handlers.ts`/`db.ts`/`instrumentation.ts`
(no route file), interception survived but the server **kept serving the old handlers**.
Those files belong only to the instrumentation graph, which is never re-run.

**Why (from source):** `next/dist/server/lib/router-server.js` captures
`let originalFetch = globalThis.fetch` (l.154) **before** `instrumentation.ts` runs. Its
`resetFetch()` (l.165–167) puts that pre-MSW `fetch` back. The hot reloaders call it on server
changes: `hot-reloader-webpack.js` l.1135, `hot-reloader-turbopack.js` l.584–586. With
`testProxy` on, Next treats its own intercepted fetch as the "original" (l.663–670), so the
test proxy isn't affected.

**Double registration:** not observed. In every run each process logged exactly one
`[msw] Node server intercepting …` and never the `already running, reusing it` guard message.
`register()` didn't run again on any edit, including edits to `instrumentation.ts`.

**Fix** (`ensureMockServer()` in `src/mocks/node.ts`, called by `apiFetch()` only when
`NODE_ENV=development`): it fetches a `/__msw/health` URL that only MSW answers; if the patch is
gone, `server.close(); server.listen()`. If the route bundle's `handlers` module is newer, it
calls `server.resetHandlers(health, ...handlers)`. With it, both bundlers:

```text
1 warm:                      2 $129.00
3 after page.tsx edit:       2 $129.00
4 after handlers.ts edit:    2 $129.00  12 EDITED     ← edited handler live
5 after db.ts edit:          2 $139.00  12 EDITED
7 after restoring files:     2 $129.00
[msw] fetch patch was reset by Next (HMR), re-applied it   (Turbopack 4×, webpack 2×)
[msw] handlers changed, reloaded them                       (Turbopack 4×, webpack 6×)
```

## 3. State leaking between parallel Playwright workers

One `next start` process serves every worker, so its MSW server, handler list and in-memory
mock DB are shared.

**Proof on the real suite.** `MSW_ISOLATION=global` switches the fixture to the naive pattern:
no test id, so one shared DB, and overrides through `server.use()` / `server.resetHandlers()`.

```text
$ MSW_ISOLATION=global npx playwright test --project=mocked --workers=4
  7 failed, 5 passed
  Expected pattern /\/orders\/NW-10424$/   Received "…/orders/NW-10428"   (order counter shared)
  Expected "5 in stock"                    Received "2 in stock"          (stock shared)
  Expected "Your card was declined"        (another test's resetHandlers() wiped this override)
  Expected "HTTP 409 · out_of_stock", "We couldn't place your order", pending button disabled…
```

**With the fix** (per-test scope: cookie → `x-msw-test-id` → per-id DB and overrides):

```text
$ npx playwright test --project=mocked --workers=4 --repeat-each=3
  36 passed
```

**Deterministic version**, `e2e/extras/isolation.spec.ts` (4/4 passed). Two browser contexts
stand in for two concurrent tests:

- leak: a global `server.use(payment-declined)` from A → B (registered nothing) gets `HTTP 402`.
- isolated: a per-test override for A → A gets 402, B reaches `/orders/NW-10424`.
- leak: shared DB → after A's order, B sees "4 in stock" and gets order `NW-10425`.
- isolated: separate ids → B sees "5 in stock" and gets `NW-10424`.

The `isolation` project depends on `mocked`, so its deliberate leak can't break parallel tests.

Test ids also include a per-run id (`PW_RUN_ID`, set once in `playwright.config.ts`). Without it,
ids repeat across runs and can hit fetch-cache entries persisted by an earlier run (§5).

## 4. `testProxy` is still experimental in Next 16.4.6

- Config key: **`experimental.testProxy`** (boolean). `node_modules/next/dist/server/config-shared.d.ts`
  l.1136–1139: *"Enables `fetch` requests to be proxied to the experimental test proxy server"*.
  Schema: `config-schema.js` l.483, `testProxy: z.boolean().optional()` under `experimental`.
- `next build` prints it as an experiment:

  ```text
  ▲ Next.js 16.4.6 (Turbopack)
  - Experiments (use with caution):
    ✓ testProxy
  ```
- Imports live under `next/experimental/testmode/playwright` (and `/msw`, broken: §1b).
- The docs bundled with the package (`node_modules/next/dist/docs`) never mention `testProxy`
  (`rg -l testProxy node_modules/next/dist/docs` → 0 files). The only "testmode"-like hit is
  `next/experimental/testing/server` for unit-testing `proxy.ts`, which is unrelated.
- It works with `next start` (router-server.js l.663), so production builds can use it, but
  only when built and started with the flag. We use a separate `.next-testmode` build.

## 5. Next's caching vs mocks

The catalog fetch goes through `catalogFetchInit()`: `cache: 'no-store'` by default, or
`next: { revalidate: N }` when `CATALOG_REVALIDATE=N`.

**A case where caching hides the mock.** Same mocked build, started with
`CATALOG_REVALIDATE=60 npm run start:mocked`:

```text
$ npx playwright test --project=mocked e2e/nextjs-step-5 -g "catalog reflects" --retries=0
  ✘ confirmation shows the order, and the catalog reflects the new stock
    Expected: "4 in stock"
    Received: "5 in stock"
```

The order really decremented stock in the mock (the confirmation is correct), but the
Server Component got the cached catalog from the data cache. Reproduced on the final build too.

**The cache survives restarts.** Entries are written to `.next/cache/fetch-cache/`:

```text
curl -b msw-test-id=probe  /   → 0.733 s   (miss: mocked 700 ms latency)
curl -b msw-test-id=probe  /   → 0.018 s   (hit)
curl -b msw-test-id=probe2 /   → 0.723 s   (miss: different key)
-- restart next start --
curl -b msw-test-id=probe  /   → 0.029 s   (still a hit after restart)
curl -b msw-test-id=probe3 /   → 0.729 s
```

The key includes request headers (`incremental-cache/index.js` `generateCacheKey`: url,
method, **headers**, body, cache…), so `x-msw-test-id` gives each test its own entries. That's
also why ids must be unique per run.

**Fix:** `apiFetch()` defaults to `cache: 'no-store'` for anything a test (or user) can change.
With it, step 5 passes in every configuration above. (Tag-based revalidation after the
mutation, `revalidateTag`/`updateTag`, is the production alternative; not exercised here.)

**What didn't hide mocks:**

- **Prerendered shells / full-route cache.** With `cacheComponents`, `/`, `/checkout` and
  `/orders/[id]` build as `◐` (partial prerender). Reading `cookies()` in `apiFetch` keeps the
  data dynamic. `.next/server/app/index.html` contains the skeleton (`product-skeleton`: 1) and
  no product data (`Mechanical keyboard`: 0), so no mock response is baked in at build time.
- **Client router cache.** Step 5 goes back to the catalog with a `<Link>` (client navigation)
  and sees the new stock.

## Also found along the way

- **TypeScript 7.0.2** (latest stable): `tsc --noEmit` reports `Cannot find name 'PageProps'` /
  `'RouteContext'` although `.next/types/routes.d.ts` is in `--listFiles`, and
  typescript-eslint throws "does not support TS 7.0". Pinned **TypeScript 6.0.3**.
- **MSW 3 API:** `onUnhandledRequest` → `onUnhandledFrame({ frame, defaults })`; `SetupServerApi`
  type → `SetupServer`.
- **Next 16 `error.tsx`** receives `{ error, retry }` (not `reset`).
- **Streaming and `load`:** `page.goto()` waits for `load`, which fires after the Suspense
  content streamed in, so the `loading.tsx` skeleton is already gone. Use `waitUntil: 'commit'`.
- **Route announcer:** Next renders an empty `<div role="alert" id="__next-route-announcer__">`,
  so a bare `getByRole('alert')` is a strict-mode violation.
- **`reuseExistingServer` is dangerous on shared machines.** Another app on :3002 was
  silently tested instead of ours. Only :3000 (your own `npm run dev`) is reused now.
