/**
 * THE SEAM. The app only ever talks to `api`. Which implementation it gets is decided
 * once, at bundle time, by EXPO_PUBLIC_API_MODE:
 *   mock  in-app fake backend, no network (default; what both E2E runners use)
 *   http  fetch() to EXPO_PUBLIC_API_URL: the local mock server, or your real API
 * EXPO_PUBLIC_* variables are inlined when the JS bundle is built, so changing them
 * means rebuilding the web export or the APK.
 */
import { httpApi } from './http'
import { mockApi } from './mock'
import type { Order, OrderLine, Product, Scenario, Session } from './types'

export interface Api {
  readonly mode: 'mock' | 'http'
  login(email: string, password: string): Promise<Session>
  listProducts(): Promise<Product[]>
  placeOrder(lines: OrderLine[]): Promise<Order>
}

export function createApi(scenario: Scenario): Api {
  return process.env.EXPO_PUBLIC_API_MODE === 'http' ? httpApi(scenario) : mockApi(scenario)
}
