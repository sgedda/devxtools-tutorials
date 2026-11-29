'use client'

import { startTransition, useActionState, useState, type FormEvent } from 'react'
import { formatMoney } from '@/lib/money'
import type { Cart } from '@/lib/types'
import { placeOrder } from './actions'
import { ShippingEstimate, type SelectedShipping } from './ShippingEstimate'
import type { CheckoutState, CheckoutValues } from './state'

export function CheckoutForm({ cart }: { cart: Cart }) {
  const [state, formAction, pending] = useActionState<CheckoutState, FormData>(placeOrder, { status: 'idle' })
  // Controlled inputs: the values survive a failed Server Action without any extra work.
  const [values, setValues] = useState<CheckoutValues>(() => ({
    fullName: 'Maya Chen',
    email: 'maya.chen@northwind.example',
    address: '',
    postalCode: '',
    shippingOption: 'standard',
    cardNumber: '',
    idempotencyKey: crypto.randomUUID(),
  }))
  const [shipping, setShipping] = useState<SelectedShipping | null>(null)

  const set = (field: keyof CheckoutValues) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  function submit(event: FormEvent<HTMLFormElement>) {
    // Calling the action ourselves (instead of <form action>) skips React 19's automatic
    // form reset, so a failed payment never wipes what the customer typed.
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  const total = cart.subtotal + (shipping?.price ?? 0)

  return (
    <form className="checkout" onSubmit={submit} aria-label="Checkout">
      <section className="card">
        <h1>Checkout</h1>

        {state.status === 'error' && !pending && (
          <div className={`recovery-banner ${state.httpStatus === 402 ? 'warning' : ''}`} role="alert" data-testid="checkout-error">
            <div>
              <strong>{state.httpStatus === 402 ? 'Your card was declined' : "We couldn't place your order"}</strong>
              <p>
                {state.message} Nothing was charged; your details are still here.
                <span className="muted small"> (HTTP {state.httpStatus} · {state.code})</span>
              </p>
            </div>
            {state.retryable && (
              <button type="submit" className="primary">
                Try again
              </button>
            )}
          </div>
        )}

        <h2 className="section-title">Shipping</h2>
        <div className="form grid2">
          <label>
            Full name
            <input name="fullName" value={values.fullName} onChange={set('fullName')} required />
          </label>
          <label>
            Email
            <input name="email" type="email" value={values.email} onChange={set('email')} required />
          </label>
          <label className="span2">
            Street address
            <input name="address" value={values.address} onChange={set('address')} required />
          </label>
          <label>
            Postal code
            <input name="postalCode" inputMode="numeric" value={values.postalCode} onChange={set('postalCode')} required />
          </label>
          <ShippingEstimate
            postalCode={values.postalCode}
            selected={values.shippingOption}
            onSelect={(option) => {
              setValues((current) => ({ ...current, shippingOption: option.id }))
              setShipping(option)
            }}
          />
        </div>
        <input type="hidden" name="shippingOption" value={values.shippingOption} />
        <input type="hidden" name="idempotencyKey" value={values.idempotencyKey} />

        <h2 className="section-title">Payment</h2>
        <div className="form">
          <label>
            Card number
            <input
              name="cardNumber"
              inputMode="numeric"
              placeholder="4242 4242 4242 4242"
              value={values.cardNumber}
              onChange={set('cardNumber')}
              required
            />
          </label>
        </div>
      </section>

      <aside className="card summary">
        <h2>Order summary</h2>
        <ul className="cart" aria-label="Cart">
          {cart.items.map((item) => (
            <li key={item.sku}>
              <div>
                <div className="item-name">{item.name}</div>
                <div className="muted small mono">
                  {item.sku} · Qty {item.quantity}
                </div>
              </div>
              <div className="num">{formatMoney(item.unitPrice * item.quantity)}</div>
            </li>
          ))}
        </ul>
        <dl className="totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{formatMoney(cart.subtotal)}</dd>
          </div>
          <div>
            <dt>Shipping</dt>
            <dd data-testid="shipping-cost">{shipping ? formatMoney(shipping.price) : '—'}</dd>
          </div>
          <div className="grand">
            <dt>Total</dt>
            <dd data-testid="order-total">{formatMoney(total)}</dd>
          </div>
        </dl>
        <button className="primary wide" type="submit" disabled={pending || !shipping}>
          {pending ? 'Processing payment…' : `Pay ${formatMoney(total)}`}
        </button>
      </aside>
    </form>
  )
}
