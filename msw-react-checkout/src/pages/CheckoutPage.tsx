import { useMemo, useState, type FormEvent } from 'react'
import { ApiError, submitCheckout } from '../api/client'
import type { Session } from '../api/session'
import type { CartItem, CheckoutConfirmation, ShippingDetails } from '../api/types'
import { cartSubtotal, formatMoney, initialCart, SHIPPING_FLAT_RATE } from '../cart'

type Submission =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'failed'; error: ApiError }
  | { kind: 'confirmed'; confirmation: CheckoutConfirmation }

export function CheckoutPage({ session }: { session: Session }) {
  const [cart, setCart] = useState<CartItem[]>(initialCart)
  const [shipping, setShipping] = useState<ShippingDetails>({
    fullName: session.user.name,
    email: session.user.email,
    address: '',
    city: '',
    postalCode: '',
  })
  const [cardNumber, setCardNumber] = useState('')
  const [submission, setSubmission] = useState<Submission>({ kind: 'idle' })
  // One idempotency key per cart: retrying the same cart can never double-charge.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())

  const subtotal = cartSubtotal(cart)
  const total = subtotal + SHIPPING_FLAT_RATE
  const outOfStockSku =
    submission.kind === 'failed' && submission.error.code === 'out_of_stock' ? submission.error.body?.sku : undefined
  const outOfStockItem = useMemo(() => cart.find((item) => item.sku === outOfStockSku), [cart, outOfStockSku])

  function update<K extends keyof ShippingDetails>(field: K) {
    return (event: { target: { value: string } }) => setShipping({ ...shipping, [field]: event.target.value })
  }

  async function placeOrder(event?: FormEvent) {
    event?.preventDefault()
    setSubmission({ kind: 'submitting' })
    const digits = cardNumber.replace(/\D/g, '')
    try {
      const confirmation = await submitCheckout({
        idempotencyKey,
        items: cart.map(({ sku, quantity }) => ({ sku, quantity })),
        shipping,
        payment: { brand: 'visa', last4: digits.slice(-4) },
      })
      setSubmission({ kind: 'confirmed', confirmation })
    } catch (error) {
      setSubmission({
        kind: 'failed',
        error: error instanceof ApiError ? error : new ApiError(0, 'unknown', 'Something went wrong.'),
      })
    }
  }

  function removeItem(sku: string) {
    setCart(cart.filter((item) => item.sku !== sku))
    setIdempotencyKey(crypto.randomUUID()) // a different cart is a different order
    setSubmission({ kind: 'idle' })
  }

  if (submission.kind === 'confirmed') {
    const { confirmation } = submission
    return (
      <section className="card confirmation" data-testid="order-confirmation">
        <div className="success-icon" aria-hidden="true">✓</div>
        <h1>Order {confirmation.orderId} confirmed</h1>
        <p>
          {confirmation.items} items · {formatMoney(confirmation.total)} charged to the card ending{' '}
          {cardNumber.replace(/\D/g, '').slice(-4)}.
        </p>
        <p className="muted">Estimated delivery {confirmation.estimatedDelivery}. A receipt is on its way to {shipping.email}.</p>
      </section>
    )
  }

  const submitting = submission.kind === 'submitting'

  return (
    <form className="checkout" onSubmit={placeOrder} aria-label="Checkout">
      <section className="card">
        <h1>Checkout</h1>

        {submission.kind === 'failed' && !outOfStockItem && (
          <div className="recovery-banner" role="alert" data-testid="checkout-error">
            <div>
              <strong>
                {submission.error.status >= 500 ? "We couldn't confirm your payment" : 'Your order could not be placed'}
              </strong>
              <p>
                {submission.error.message} Nothing was charged, and your cart and details are saved.
                <span className="muted small"> (HTTP {submission.error.status} · {submission.error.code})</span>
              </p>
            </div>
            <button type="button" className="primary" onClick={() => placeOrder()}>
              Try again
            </button>
          </div>
        )}

        {outOfStockItem && (
          <div className="recovery-banner warning" role="alert" data-testid="out-of-stock">
            <div>
              <strong>{outOfStockItem.name} just sold out</strong>
              <p>Remove it to continue. Everything else in your order is still reserved.</p>
            </div>
            <button type="button" className="primary" onClick={() => removeItem(outOfStockItem.sku)}>
              Remove item
            </button>
          </div>
        )}

        <h2 className="section-title">Shipping</h2>
        <div className="form grid">
          <label>
            Full name
            <input value={shipping.fullName} onChange={update('fullName')} required />
          </label>
          <label>
            Email
            <input type="email" value={shipping.email} onChange={update('email')} required />
          </label>
          <label className="span-2">
            Street address
            <input value={shipping.address} onChange={update('address')} required />
          </label>
          <label>
            City
            <input value={shipping.city} onChange={update('city')} required />
          </label>
          <label>
            Postal code
            <input value={shipping.postalCode} onChange={update('postalCode')} required />
          </label>
        </div>

        <h2 className="section-title">Payment</h2>
        <div className="form">
          <label>
            Card number
            <input
              inputMode="numeric"
              placeholder="4242 4242 4242 4242"
              value={cardNumber}
              onChange={(event) => setCardNumber(event.target.value)}
              required
            />
          </label>
        </div>
      </section>

      <aside className="card summary">
        <h2>Order summary</h2>
        <ul className="cart" aria-label="Cart">
          {cart.map((item) => (
            <li key={item.sku} className={item.sku === outOfStockSku ? 'unavailable' : ''}>
              <div>
                <div className="item-name">{item.name}</div>
                <div className="muted small">{item.variant}</div>
                <div className="muted small mono-light">
                  {item.sku} · Qty {item.quantity}
                </div>
                {item.sku === outOfStockSku && <div className="stock-flag">Out of stock</div>}
              </div>
              <div className="num">{formatMoney(item.unitPrice * item.quantity)}</div>
            </li>
          ))}
        </ul>
        <dl className="totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{formatMoney(subtotal)}</dd>
          </div>
          <div>
            <dt>Shipping</dt>
            <dd>{formatMoney(SHIPPING_FLAT_RATE)}</dd>
          </div>
          <div className="grand">
            <dt>Total</dt>
            <dd data-testid="order-total">{formatMoney(total)}</dd>
          </div>
        </dl>
        <button className="primary wide" type="submit" disabled={submitting || cart.length === 0 || !!outOfStockItem}>
          {submitting ? 'Placing order…' : `Place order · ${formatMoney(total)}`}
        </button>
      </aside>
    </form>
  )
}
