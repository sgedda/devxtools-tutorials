import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ApiError, apiFetch } from '@/lib/api'
import { formatMoney } from '@/lib/money'
import type { Order } from '@/lib/types'

/** Step 5: the confirmation page reads the order back from the (mocked) upstream API. */
export default async function OrderPage({ params }: PageProps<'/orders/[id]'>) {
  const { id } = await params
  const order = await apiFetch<Order>(`/orders/${encodeURIComponent(id)}`).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound()
    throw error
  })
  const items = order.items.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <section className="card confirmation" data-testid="order-confirmation">
      <div className="success-icon" aria-hidden="true">✓</div>
      <h1>Order {order.id} confirmed</h1>
      <p>
        {items} items · <strong data-testid="confirmation-total">{formatMoney(order.total)}</strong> charged (payment{' '}
        <span className="mono">{order.chargeId}</span>)
      </p>
      <p className="muted">
        {order.shipping.option.label} shipping to {order.shipping.address}, {order.shipping.postalCode} ·{' '}
        {order.shipping.option.eta}
      </p>
      <ul className="cart compact" aria-label="Ordered items">
        {order.items.map((item) => (
          <li key={item.sku}>
            <span>
              {item.name} × {item.quantity}
            </span>
            <span className="num">{formatMoney(item.unitPrice * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <div className="actions">
        <a className="secondary button" href={`/orders/${order.id}/receipt`}>
          Download receipt
        </a>
        <Link className="primary button" href="/">
          Back to catalog
        </Link>
      </div>
    </section>
  )
}
