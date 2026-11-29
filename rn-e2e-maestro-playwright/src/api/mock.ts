import * as backend from './backend'
import type { Api } from './client'
import { ApiError, type Scenario } from './types'

const LATENCY_MS = 400 // long enough to see the loading state, short enough for fast tests

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function respond<T>(result: backend.BackendResult<T>): Promise<T> {
  await wait(LATENCY_MS)
  if (result.status !== 200) {
    const { error, message } = result.body as { error: string; message: string }
    throw new ApiError(result.status, error, message)
  }
  return result.body as T
}

export function mockApi(scenario: Scenario): Api {
  return {
    mode: 'mock',
    login: (email, password) => respond(backend.login(email, password)),
    listProducts: () => respond(backend.listProducts(scenario)),
    placeOrder: (lines) => respond(backend.placeOrder(lines, scenario)),
  }
}
