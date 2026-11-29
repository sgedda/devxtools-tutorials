import { Platform } from 'react-native'
import type { Api } from './client'
import { ApiError, type Scenario } from './types'

/**
 * Default base URL for the local mock server (mock-server/server.ts, port 4010).
 * The Android emulator reaches the host machine at 10.0.2.2, not 127.0.0.1.
 */
const DEFAULT_URL = Platform.OS === 'android' ? 'http://10.0.2.2:4010' : 'http://127.0.0.1:4010'
export const API_URL = process.env.EXPO_PUBLIC_API_URL || DEFAULT_URL

async function request<T>(scenario: Scenario, path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', 'X-Scenario': scenario, ...init.headers },
    })
  } catch {
    throw new ApiError(0, 'network_error', `Could not reach ${API_URL}.`)
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, body?.error ?? 'http_error', body?.message ?? `HTTP ${response.status}`)
  return body as T
}

export function httpApi(scenario: Scenario): Api {
  return {
    mode: 'http',
    login: (email, password) => request(scenario, '/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
    listProducts: () => request(scenario, '/products'),
    placeOrder: (lines) => request(scenario, '/orders', { method: 'POST', body: JSON.stringify({ lines }) }),
  }
}
