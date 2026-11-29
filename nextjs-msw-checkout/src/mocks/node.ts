import { http, HttpResponse } from 'msw'
import { setupServer, type SetupServer } from 'msw/node'
import { API_URL } from '@/lib/config'
import { handlers } from './handlers'

const KEY = Symbol.for('northwind.msw.server')
const HANDLERS_KEY = Symbol.for('northwind.msw.handlers')
type GlobalWithServer = typeof globalThis & { [KEY]?: SetupServer; [HANDLERS_KEY]?: unknown }

const HEALTH_URL = `${API_URL}/__msw/health`
/** Answers only when MSW's fetch patch is in place. Used by ensureMockServer() in dev. */
const health = http.get(HEALTH_URL, () => new HttpResponse(null, { status: 204, headers: { 'x-msw': '1' } }))

const listenOptions: Parameters<SetupServer['listen']>[0] = {
  // Strict for the upstream API: an unmocked endpoint is a bug in the test setup.
  // Everything else (Next internals, telemetry) passes through untouched.
  onUnhandledFrame({ frame, defaults }) {
    if (frame.protocol !== 'http') return
    const { request } = frame.data as { request: Request }
    if (request.url.startsWith(API_URL)) defaults.error()
  },
}

/** The running MSW server, if any (route handlers use it for the global `server.use()` demo). */
export function getMockServer(): SetupServer | undefined {
  return (globalThis as GlobalWithServer)[KEY]
}

export function startMockServer(): SetupServer {
  const g = globalThis as GlobalWithServer
  // Guard against a second register() in the same process: patching fetch twice would
  // stack interceptors. (Not observed on Next 16.4.6, see FINDINGS.md, but cheap.)
  if (g[KEY]) {
    console.log('[msw] Node server already running, reusing it')
    return g[KEY]
  }

  const server = setupServer(health, ...handlers)
  server.listen(listenOptions)
  g[KEY] = server
  g[HANDLERS_KEY] = handlers
  console.log(`[msw] Node server intercepting ${API_URL} (pid ${process.pid})`)
  return server
}

/**
 * DEV ONLY (`next dev`). Two things go wrong after you edit a file (FINDINGS.md §2):
 *  1. Server HMR calls Next's internal resetFetch(), which puts back the `fetch` that existed
 *     BEFORE instrumentation.ts ran, silently removing MSW's patch (webpack: any edit).
 *  2. instrumentation.ts never re-runs, so edits to the handlers never reach the server.
 * This re-applies the patch when it's gone and swaps in the freshly compiled handlers.
 */
export async function ensureMockServer(): Promise<void> {
  const g = globalThis as GlobalWithServer
  const server = g[KEY]
  if (!server) return

  if (g[HANDLERS_KEY] !== handlers) {
    server.resetHandlers(health, ...handlers)
    g[HANDLERS_KEY] = handlers
    console.log('[msw] handlers changed, reloaded them')
  }

  const patched = await fetch(HEALTH_URL, { cache: 'no-store' })
    .then((response) => response.headers.get('x-msw') === '1')
    .catch(() => false)
  if (!patched) {
    server.close()
    server.listen(listenOptions)
    console.log('[msw] fetch patch was reset by Next (HMR), re-applied it')
  }
}
