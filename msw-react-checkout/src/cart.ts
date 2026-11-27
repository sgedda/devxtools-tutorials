import type { CartItem } from './api/types'

/** The cart a returning customer has waiting at checkout. */
export const initialCart: CartItem[] = [
  { sku: 'NW-KBD-01', name: 'Mechanical keyboard', variant: 'Linear switches · US layout', unitPrice: 129, quantity: 1 },
  { sku: 'NW-HDPHN-02', name: 'Noise-cancelling headphones', variant: 'Graphite', unitPrice: 249, quantity: 1 },
  { sku: 'NW-DOCK-03', name: 'USB-C dock, 11-in-1', variant: '100 W pass-through', unitPrice: 89, quantity: 2 },
]

export const SHIPPING_FLAT_RATE = 12

export function cartSubtotal(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
}

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount)
}
