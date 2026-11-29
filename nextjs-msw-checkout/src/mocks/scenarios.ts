import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import { API_URL } from '@/lib/config'
import type { Scenario, ScenarioName } from './scope'

/** Which upstream endpoint each scenario changes. */
export const scenarioTargets: Record<ScenarioName, { method: 'GET' | 'POST'; path: string }> = {
  'payment-declined': { method: 'POST', path: '/payments/charges' },
  'payment-error': { method: 'POST', path: '/payments/charges' },
  'payment-slow': { method: 'POST', path: '/payments/charges' },
  'catalog-down': { method: 'GET', path: '/catalog/products' },
  'out-of-stock': { method: 'POST', path: '/orders' },
}

export function scenariosFor(method: string, path: string): ScenarioName[] {
  return (Object.keys(scenarioTargets) as ScenarioName[]).filter(
    (name) => scenarioTargets[name].method === method && scenarioTargets[name].path === path,
  )
}

/**
 * The response a scenario produces. `undefined` means "carry on with the default handler"
 * (used by payment-slow, which only adds latency).
 */
export async function scenarioResponse(scenario: Scenario): Promise<Response | undefined> {
  switch (scenario.name) {
    case 'payment-declined':
      return HttpResponse.json(
        { error: 'card_declined', message: 'The card was declined by the issuing bank.' },
        { status: 402 },
      )
    case 'payment-error':
      return HttpResponse.json(
        { error: 'payment_provider_unavailable', message: 'The payment provider is temporarily unavailable.' },
        { status: 500 },
      )
    case 'payment-slow':
      await delay(scenario.delayMs ?? 3500)
      return undefined
    case 'catalog-down':
      return HttpResponse.json(
        { error: 'catalog_unavailable', message: 'The catalog service is down for maintenance.' },
        { status: 503 },
      )
    case 'out-of-stock':
      return HttpResponse.json(
        { error: 'out_of_stock', message: 'An item in your cart is no longer available.', sku: scenario.sku },
        { status: 409 },
      )
  }
}

/**
 * The naive alternative: a plain MSW handler for `server.use()`. It applies to EVERY request
 * the Next.js server makes, from every test. Kept to demonstrate the leak (e2e/extras/isolation.spec.ts).
 */
export function globalScenarioHandler(scenario: Scenario): HttpHandler {
  const { method, path } = scenarioTargets[scenario.name]
  const resolver = () => scenarioResponse(scenario)
  const options = scenario.times ? { once: scenario.times === 1 } : undefined
  return method === 'GET' ? http.get(`${API_URL}${path}`, resolver, options) : http.post(`${API_URL}${path}`, resolver, options)
}
