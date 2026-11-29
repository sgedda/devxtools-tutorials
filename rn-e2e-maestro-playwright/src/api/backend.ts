/**
 * The fake backend: plain functions and fixed data, no React Native and no Node APIs.
 * Used in two places:
 *  - in the app, by the "mock" API client (src/api/mock.ts), so no network at all
 *  - by the local mock server (mock-server/server.ts), which the "http" client calls
 * Only type imports here, so Node can run this file directly (type stripping).
 */
import type { Order, OrderLine, Product, Scenario, Session } from './types'

export const DEMO_USER = { email: 'maya@northwind.example', password: 'northwind', name: 'Maya' }

export const PRODUCTS: Product[] = [
  { sku: 'NW-KBD-01', name: 'Mechanical keyboard', description: 'Linear switches, aluminium case.', price: 129 },
  { sku: 'NW-HDPHN-02', name: 'Noise-cancelling headphones', description: 'Over-ear, 30 h battery.', price: 249 },
  { sku: 'NW-DOCK-03', name: 'USB-C dock', description: 'Dual 4K output, 100 W charging.', price: 89 },
]

export type BackendResult<T> = { status: 200; body: T } | { status: number; body: { error: string; message: string } }

export function login(email: string, password: string): BackendResult<Session> {
  if (email.trim().toLowerCase() === DEMO_USER.email && password === DEMO_USER.password) {
    return { status: 200, body: { token: 'tok_demo_maya', name: DEMO_USER.name } }
  }
  return { status: 401, body: { error: 'invalid_credentials', message: 'Wrong email or password.' } }
}

export function listProducts(scenario: Scenario): BackendResult<Product[]> {
  return { status: 200, body: scenario === 'empty-catalog' ? [] : PRODUCTS }
}

export function placeOrder(lines: OrderLine[], scenario: Scenario): BackendResult<Order> {
  if (lines.length === 0) return { status: 422, body: { error: 'empty_cart', message: 'Your cart is empty.' } }
  if (scenario === 'payment-declined') {
    return { status: 402, body: { error: 'card_declined', message: 'Your card was declined. Nothing was charged.' } }
  }
  const total = lines.reduce((sum, line) => {
    const product = PRODUCTS.find((p) => p.sku === line.sku)
    return sum + (product ? product.price * line.quantity : 0)
  }, 0)
  const items = lines.reduce((sum, line) => sum + line.quantity, 0)
  // Deterministic order number, so both runners can assert the same text.
  return { status: 200, body: { id: 'NW-1001', total, items } }
}

export function isScenario(value: unknown): value is Scenario {
  return value === 'default' || value === 'empty-catalog' || value === 'payment-declined'
}
