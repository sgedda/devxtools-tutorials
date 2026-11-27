import { delay, http, HttpResponse } from 'msw'
import type { ApiErrorBody, CheckoutRequest, OrderStatus } from '../api/types'
import { demoUser, inventory, orders, prices } from './data'

/** Simulated network latency, so loading states are visible like they are in production. */
export const API_LATENCY_MS = 650
export const PAGE_SIZE = 6

/** Stripe-style test card: fails once with a transient 500, the retry (same idempotency key) succeeds. */
export const TRANSIENT_FAILURE_CARD_LAST4 = '0119'

function errorResponse(status: number, body: ApiErrorBody) {
  return HttpResponse.json(body, { status })
}

/**
 * Access tokens look like `at_live_*` (valid) or `at_expired_*` (expired).
 * Returns an error response when the request is not authenticated, otherwise null.
 */
function requireAuth(request: Request) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer /, '')
  if (!token) {
    return errorResponse(401, { error: 'unauthorized', message: 'Sign in to continue.' })
  }
  if (token.startsWith('at_expired_')) {
    return errorResponse(401, { error: 'token_expired', message: 'Your access token has expired.' })
  }
  return null
}

const failedOnce = new Set<string>()
let nextOrderNumber = 10424

export const handlers = [
  http.post('/api/auth/login', async ({ request }) => {
    const { email, password } = (await request.json()) as { email: string; password: string }
    await delay(API_LATENCY_MS)
    if (email !== demoUser.email || password.length < 8) {
      return errorResponse(401, { error: 'invalid_credentials', message: 'Email or password is incorrect.' })
    }
    return HttpResponse.json({
      accessToken: `at_live_${crypto.randomUUID().slice(0, 8)}`,
      refreshToken: `rt_${crypto.randomUUID().slice(0, 8)}`,
      user: demoUser,
    })
  }),

  http.post('/api/auth/refresh', async ({ request }) => {
    const { refreshToken } = (await request.json()) as { refreshToken: string }
    await delay(1500) // token refresh is a separate round-trip, keep it visible
    if (!refreshToken?.startsWith('rt_') || refreshToken === 'rt_revoked') {
      return errorResponse(401, { error: 'refresh_token_invalid', message: 'Please sign in again.' })
    }
    return HttpResponse.json({
      accessToken: `at_live_${crypto.randomUUID().slice(0, 8)}`,
      refreshToken: `rt_${crypto.randomUUID().slice(0, 8)}`,
      user: demoUser,
    })
  }),

  // GET /api/orders?q=&status=&page=
  http.get('/api/orders', async ({ request }) => {
    const unauthorized = requireAuth(request)
    if (unauthorized) return unauthorized

    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
    const status = (url.searchParams.get('status') ?? 'all') as OrderStatus | 'all'
    const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'))

    await delay(API_LATENCY_MS)

    const matches = orders.filter(
      (order) =>
        (status === 'all' || order.status === status) &&
        (!q || [order.id, order.customer, order.email].some((field) => field.toLowerCase().includes(q))),
    )
    const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
    return HttpResponse.json({
      orders: matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      page,
      pageSize: PAGE_SIZE,
      total: matches.length,
      totalPages,
    })
  }),

  http.post('/api/checkout', async ({ request }) => {
    const unauthorized = requireAuth(request)
    if (unauthorized) return unauthorized

    const body = (await request.json()) as CheckoutRequest
    await delay(900)

    if (body.payment.last4 === TRANSIENT_FAILURE_CARD_LAST4 && !failedOnce.has(body.idempotencyKey)) {
      failedOnce.add(body.idempotencyKey)
      return errorResponse(500, {
        error: 'payment_provider_timeout',
        message: 'The payment provider timed out before confirming the charge.',
      })
    }

    for (const item of body.items) {
      if ((inventory[item.sku] ?? 0) < item.quantity) {
        return errorResponse(409, {
          error: 'out_of_stock',
          message: 'An item in your cart is no longer available.',
          sku: item.sku,
          available: inventory[item.sku] ?? 0,
        })
      }
    }

    const subtotal = body.items.reduce((sum, item) => sum + (prices[item.sku] ?? 0) * item.quantity, 0)
    return HttpResponse.json(
      {
        orderId: `NW-${nextOrderNumber++}`,
        total: subtotal + 12,
        items: body.items.reduce((sum, item) => sum + item.quantity, 0),
        estimatedDelivery: 'Tue, Dec 1',
      },
      { status: 201 },
    )
  }),
]
