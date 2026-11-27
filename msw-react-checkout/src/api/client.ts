import { clearSession, emit, loadSession, saveSession, type Session } from './session'
import type {
  ApiErrorBody,
  CheckoutConfirmation,
  CheckoutRequest,
  OrdersPage,
  OrderStatus,
} from './types'

/**
 * A typed error for everything that can go wrong talking to the API.
 * `status === 0` means the request never got an HTTP response at all.
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly body: ApiErrorBody | null

  constructor(status: number, code: string, message: string, body: ApiErrorBody | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.body = body
  }

  /** True when there is no API to talk to (network down, proxy can't connect, gateway errors). */
  get isUnreachable(): boolean {
    return this.code === 'api_unreachable'
  }
}

async function parseError(response: Response): Promise<ApiError> {
  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    const body = (await response.json()) as ApiErrorBody
    return new ApiError(response.status, body.error, body.message, body)
  }
  // A non-JSON error page means something in front of the API answered
  // (a dev proxy or gateway that couldn't reach the backend), not the API.
  return new ApiError(
    response.status,
    'api_unreachable',
    `The orders API did not respond (HTTP ${response.status}).`,
  )
}

async function send(path: string, init: RequestInit, session: Session | null): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (session) headers.set('Authorization', `Bearer ${session.accessToken}`)
  try {
    return await fetch(path, { ...init, headers })
  } catch (error) {
    if (init.signal?.aborted) throw error // a newer request replaced this one
    throw new ApiError(0, 'api_unreachable', 'Network error: the orders API could not be reached.')
  }
}

let refreshInFlight: Promise<Session> | null = null

/** Exchange the refresh token for a new access token. Concurrent 401s share one refresh. */
function refreshSession(session: Session): Promise<Session> {
  refreshInFlight ??= (async () => {
    emit({ type: 'refreshing' })
    const response = await send(
      '/api/auth/refresh',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      },
      null,
    )
    if (!response.ok) {
      clearSession('expired')
      throw await parseError(response)
    }
    const next = (await response.json()) as Session
    saveSession(next)
    emit({ type: 'refreshed' })
    return next
  })().finally(() => {
    refreshInFlight = null
  })
  return refreshInFlight
}

/**
 * fetch() + JSON + auth. On `401 token_expired` it refreshes the session once
 * and replays the original request; if the refresh fails the user is signed out.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = loadSession()
  let response = await send(path, init, session)

  if (response.status === 401 && session) {
    const error = await parseError(response.clone())
    if (error.code === 'token_expired') {
      const refreshed = await refreshSession(session)
      response = await send(path, init, refreshed)
    }
  }

  if (!response.ok) throw await parseError(response)
  return (await response.json()) as T
}

export interface OrdersQuery {
  q: string
  status: OrderStatus | 'all'
  page: number
}

export function fetchOrders(query: OrdersQuery, signal?: AbortSignal): Promise<OrdersPage> {
  const params = new URLSearchParams({ q: query.q, status: query.status, page: String(query.page) })
  return apiFetch<OrdersPage>(`/api/orders?${params}`, { signal })
}

export function submitCheckout(body: CheckoutRequest): Promise<CheckoutConfirmation> {
  return apiFetch<CheckoutConfirmation>('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export async function signIn(email: string, password: string): Promise<Session> {
  const session = await apiFetch<Session>('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  saveSession(session)
  return session
}
