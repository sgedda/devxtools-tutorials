'use server'

import { redirect } from 'next/navigation'
import { ApiError, apiFetch } from '@/lib/api'
import type { Cart, Charge, Order, ShippingQuote } from '@/lib/types'
import type { CheckoutState, CheckoutValues } from './state'

/**
 * Step 3: the payment call happens here, in a Server Action, on the server.
 * MSW's Node server intercepts both upstream requests (charge, then order).
 */
export async function placeOrder(_previous: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const values = Object.fromEntries(formData) as unknown as CheckoutValues
  const digits = values.cardNumber.replace(/\D/g, '')
  if (digits.length < 12) {
    return { status: 'error', code: 'invalid_card', message: 'Enter a valid card number.', httpStatus: 400, retryable: false }
  }

  let order: Order
  try {
    // Never trust prices from the browser: re-read the cart and the shipping quote server-side.
    const [cart, quote] = await Promise.all([
      apiFetch<Cart>('/carts/current'),
      apiFetch<ShippingQuote>(`/shipping/quote?postalCode=${encodeURIComponent(values.postalCode)}`),
    ])
    const option = quote.options.find((o) => o.id === values.shippingOption) ?? quote.options[0]
    const amount = cart.subtotal + option.price

    const charge = await apiFetch<Charge>('/payments/charges', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, last4: digits.slice(-4), idempotencyKey: values.idempotencyKey }),
    })

    order = await apiFetch<Order>('/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chargeId: charge.id,
        items: cart.items,
        shipping: { name: values.fullName, email: values.email, address: values.address, postalCode: quote.postalCode, option },
      }),
    })
  } catch (error) {
    if (!(error instanceof ApiError)) throw error
    return {
      status: 'error',
      code: error.code,
      message: error.message,
      httpStatus: error.status,
      retryable: error.status === 0 || error.status >= 500 || error.status === 402,
    }
  }

  redirect(`/orders/${order.id}`)
}
