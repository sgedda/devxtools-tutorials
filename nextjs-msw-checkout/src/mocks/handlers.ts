/**
 * Default MSW handlers for the upstream commerce API.
 *
 * The SAME handlers run in two places:
 *  - Node (setupServer in src/mocks/node.ts): fetches from Server Components, Server Actions, Route Handlers
 *  - the browser (setupWorker in src/mocks/browser.ts): fetches from Client Components
 */
import { delay, http, HttpResponse } from 'msw'
import { API_URL } from '@/lib/config'
import type { CartItem, Order, ShippingQuote } from '@/lib/types'
import { scenarioResponse, scenariosFor } from './scenarios'
import { getScope, scopeIdOf, takeScenario } from './scope'

/** Realistic latency so loading states are visible. */
export const LATENCY_MS = { catalog: 700, cart: 300, shipping: 600, payment: 1100, orders: 400 }

const api = (path: string) => `${API_URL}${path}`

/** Apply a per-test scenario override for this endpoint, if the current test registered one. */
async function override(request: Request, method: string, path: string) {
  const scenario = takeScenario(scopeIdOf(request), scenariosFor(method, path))
  return scenario ? scenarioResponse(scenario) : undefined
}

function quoteFor(postalCode: string): ShippingQuote {
  const remote = /^9/.test(postalCode) // far-away postal codes cost more
  return {
    postalCode,
    options: [
      { id: 'standard', label: 'Standard', price: remote ? 9 : 0, eta: remote ? '4–6 business days' : '2–4 business days' },
      { id: 'express', label: 'Express', price: remote ? 29 : 19, eta: remote ? '2 business days' : 'Next business day' },
    ],
  }
}

export const handlers = [
  http.get(api('/catalog/products'), async ({ request }) => {
    const overridden = await override(request, 'GET', '/catalog/products')
    if (overridden) return overridden
    await delay(LATENCY_MS.catalog)
    return HttpResponse.json({ products: getScope(scopeIdOf(request)).db.products })
  }),

  http.get(api('/carts/current'), async ({ request }) => {
    await delay(LATENCY_MS.cart)
    return HttpResponse.json(getScope(scopeIdOf(request)).db.cart)
  }),

  // Called from the browser (ShippingEstimate) AND from the checkout Server Action.
  http.get(api('/shipping/quote'), async ({ request }) => {
    const postalCode = new URL(request.url).searchParams.get('postalCode') ?? ''
    await delay(LATENCY_MS.shipping)
    if (!/^\d{3}\s?\d{2}$|^\d{5}$/.test(postalCode)) {
      return HttpResponse.json({ error: 'invalid_postal_code', message: 'Enter a 5-digit postal code.' }, { status: 422 })
    }
    return HttpResponse.json(quoteFor(postalCode.replace(/\s/g, '')))
  }),

  http.post(api('/payments/charges'), async ({ request }) => {
    const overridden = await override(request, 'POST', '/payments/charges')
    if (overridden) return overridden
    const body = (await request.json()) as { amount: number; last4: string; idempotencyKey: string }
    await delay(LATENCY_MS.payment)
    const { db } = getScope(scopeIdOf(request))
    const charge = db.charges.get(body.idempotencyKey) ?? { id: `ch_${body.idempotencyKey.slice(0, 8)}`, amount: body.amount, last4: body.last4 }
    db.charges.set(body.idempotencyKey, charge)
    return HttpResponse.json(charge, { status: 201 })
  }),

  http.post(api('/orders'), async ({ request }) => {
    const overridden = await override(request, 'POST', '/orders')
    if (overridden) return overridden
    const body = (await request.json()) as Pick<Order, 'chargeId' | 'shipping'> & { items: CartItem[] }
    await delay(LATENCY_MS.orders)
    const { db } = getScope(scopeIdOf(request))

    if (![...db.charges.values()].some((charge) => charge.id === body.chargeId)) {
      return HttpResponse.json({ error: 'charge_not_found', message: 'Unknown payment.' }, { status: 422 })
    }
    for (const item of body.items) {
      const product = db.products.find((p) => p.sku === item.sku)
      if (!product || product.stock < item.quantity) {
        return HttpResponse.json(
          { error: 'out_of_stock', message: 'An item in your cart is no longer available.', sku: item.sku },
          { status: 409 },
        )
      }
    }
    // Stateful: placing an order really reduces stock in this test's copy of the backend.
    for (const item of body.items) db.products.find((p) => p.sku === item.sku)!.stock -= item.quantity

    const subtotal = body.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
    const order: Order = {
      id: `NW-${db.nextOrderNumber++}`,
      chargeId: body.chargeId,
      items: body.items,
      shipping: body.shipping,
      total: subtotal + body.shipping.option.price,
      status: 'confirmed',
      placedAt: new Date().toISOString(),
    }
    db.orders.set(order.id, order)
    return HttpResponse.json(order, { status: 201 })
  }),

  http.get(api('/orders/:id'), async ({ request, params }) => {
    await delay(LATENCY_MS.orders)
    const order = getScope(scopeIdOf(request)).db.orders.get(String(params.id))
    if (!order) return HttpResponse.json({ error: 'not_found', message: 'Order not found.' }, { status: 404 })
    return HttpResponse.json(order)
  }),
]
