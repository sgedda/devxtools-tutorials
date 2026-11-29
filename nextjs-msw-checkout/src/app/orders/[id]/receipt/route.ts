import { ApiError, apiFetch } from '@/lib/api'
import type { Order } from '@/lib/types'

/** A Route Handler that also calls the upstream API server-side (and is mocked the same way). */
export async function GET(_request: Request, { params }: RouteContext<'/orders/[id]/receipt'>) {
  const { id } = await params
  try {
    const order = await apiFetch<Order>(`/orders/${encodeURIComponent(id)}`)
    const lines = [
      `Northwind Supply receipt for ${order.id}`,
      ...order.items.map((item) => `${item.quantity} x ${item.name} (${item.sku})  $${(item.unitPrice * item.quantity).toFixed(2)}`),
      `Shipping (${order.shipping.option.label})  $${order.shipping.option.price.toFixed(2)}`,
      `Total charged  $${order.total.toFixed(2)}`,
      `Payment ${order.chargeId}`,
    ]
    return new Response(lines.join('\n') + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  } catch (error) {
    const status = error instanceof ApiError && error.status ? error.status : 502
    return new Response('Receipt unavailable\n', { status })
  }
}
