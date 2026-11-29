import 'server-only'
import { cookies } from 'next/headers'
import { API_URL, serverMswEnabled, TEST_ID_COOKIE, TEST_ID_HEADER } from './config'
import type { ApiErrorBody } from './types'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly sku?: string

  constructor(status: number, code: string, message: string, sku?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.sku = sku
  }
}

type ApiInit = RequestInit & { next?: { revalidate?: number | false; tags?: string[] } }

/**
 * Server-side client for the upstream API, used by Server Components, Server Actions
 * and Route Handlers. It runs in Node, so the browser's service worker never sees it:
 * MSW's Node server (started in instrumentation.ts) intercepts it instead.
 */
export async function apiFetch<T>(path: string, init: ApiInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')

  // Test-only: forward the Playwright test id so mock state and overrides stay per test.
  if (serverMswEnabled()) {
    if (process.env.NODE_ENV === 'development' && process.env.MSW_DEV_SELF_HEAL !== 'false') {
      // Keep MSW alive across `next dev` hot reloads (see src/mocks/node.ts).
      // MSW_DEV_SELF_HEAL=false turns this off to reproduce the problem (FINDINGS.md §2).
      const { ensureMockServer } = await import('@/mocks/node')
      await ensureMockServer()
    }
    const testId = (await cookies()).get(TEST_ID_COOKIE)?.value
    if (testId) headers.set(TEST_ID_HEADER, testId)
  }

  let response: Response
  try {
    // Fresh data by default: a cached response would hide what the mock returns now.
    response = await fetch(`${API_URL}${path}`, {
      ...(init.next || init.cache ? {} : { cache: 'no-store' as const }),
      ...init,
      headers,
    })
  } catch {
    throw new ApiError(0, 'upstream_unreachable', `Could not reach the commerce API at ${API_URL}.`)
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiErrorBody | null
    throw new ApiError(
      response.status,
      body?.error ?? 'upstream_error',
      body?.message ?? `The commerce API answered HTTP ${response.status}.`,
      body?.sku,
    )
  }
  return (await response.json()) as T
}

/** How the catalog is fetched. CATALOG_REVALIDATE=60 switches to the data cache (see FINDINGS.md). */
export function catalogFetchInit(): ApiInit {
  const seconds = Number(process.env.CATALOG_REVALIDATE ?? '')
  return seconds > 0 ? { next: { revalidate: seconds } } : { cache: 'no-store' }
}
