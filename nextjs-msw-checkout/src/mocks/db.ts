import type { Cart, Charge, Order, Product } from '@/lib/types'

/** One isolated copy of the fake commerce backend. Every Playwright test gets its own. */
export interface Db {
  products: Product[]
  cart: Cart
  charges: Map<string, Charge>
  orders: Map<string, Order>
  nextOrderNumber: number
}

const catalog: Product[] = [
  { sku: 'NW-KBD-01', name: 'Mechanical keyboard', description: 'Linear switches, aluminium case, US layout.', price: 129, stock: 12, category: 'Peripherals' },
  { sku: 'NW-HDPHN-02', name: 'Noise-cancelling headphones', description: 'Over-ear, 30 h battery, multipoint Bluetooth.', price: 249, stock: 5, category: 'Audio' },
  { sku: 'NW-DOCK-03', name: 'USB-C dock, 11-in-1', description: 'Dual 4K output and 100 W pass-through charging.', price: 89, stock: 30, category: 'Accessories' },
  { sku: 'NW-MON-04', name: '27" 4K monitor', description: 'IPS panel, USB-C with 90 W power delivery.', price: 399, stock: 8, category: 'Displays' },
  { sku: 'NW-CAM-05', name: '1080p webcam', description: 'Auto-framing, dual microphones, privacy shutter.', price: 79, stock: 21, category: 'Peripherals' },
  { sku: 'NW-LAMP-06', name: 'Desk lamp with wireless charger', description: 'Dimmable LED with a 15 W Qi pad in the base.', price: 59, stock: 16, category: 'Workspace' },
]

export function seedDb(): Db {
  const products = catalog.map((product) => ({ ...product }))
  const items = [
    { sku: 'NW-KBD-01', name: 'Mechanical keyboard', unitPrice: 129, quantity: 1 },
    { sku: 'NW-HDPHN-02', name: 'Noise-cancelling headphones', unitPrice: 249, quantity: 1 },
    { sku: 'NW-DOCK-03', name: 'USB-C dock, 11-in-1', unitPrice: 89, quantity: 2 },
  ]
  return {
    products,
    cart: { id: 'cart_7f3a', items, subtotal: items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0) },
    charges: new Map(),
    orders: new Map(),
    nextOrderNumber: 10424,
  }
}
