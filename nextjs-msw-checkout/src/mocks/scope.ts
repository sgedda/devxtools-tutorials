/**
 * Per-test state for the Node-side mocks.
 *
 * One Next.js server serves every Playwright worker, so one MSW server (and its handlers)
 * is shared by all tests running in parallel. To keep tests independent, each request
 * carries a test id (cookie → header, see src/lib/api.ts) and handlers look up the
 * database and the scenario overrides for that id only.
 *
 * Stored on globalThis: instrumentation.ts, route handlers and server actions are bundled
 * separately, so a plain module-level Map would exist once per bundle (and again after HMR).
 */
import { TEST_ID_HEADER } from '@/lib/config'
import { seedDb, type Db } from './db'

export type ScenarioName = 'payment-declined' | 'payment-error' | 'payment-slow' | 'catalog-down' | 'out-of-stock'

export interface Scenario {
  name: ScenarioName
  /** Apply this many times, then fall back to the default behaviour. Omit for "until reset". */
  times?: number
  /** For out-of-stock: which SKU sold out. */
  sku?: string
  /** For payment-slow: delay in ms. */
  delayMs?: number
}

interface ScopeState {
  db: Db
  scenarios: Scenario[]
}

const KEY = Symbol.for('northwind.msw.scopes')
type GlobalWithScopes = typeof globalThis & { [KEY]?: Map<string, ScopeState> }

function scopes(): Map<string, ScopeState> {
  const g = globalThis as GlobalWithScopes
  g[KEY] ??= new Map()
  return g[KEY]
}

export const DEFAULT_SCOPE = 'default'

export function scopeIdOf(request: Request): string {
  return request.headers.get(TEST_ID_HEADER) ?? DEFAULT_SCOPE
}

export function getScope(id: string): ScopeState {
  let scope = scopes().get(id)
  if (!scope) {
    scope = { db: seedDb(), scenarios: [] }
    scopes().set(id, scope)
  }
  return scope
}

export function resetScope(id: string): void {
  scopes().delete(id)
}

export function addScenarios(id: string, scenarios: Scenario[]): void {
  getScope(id).scenarios.push(...scenarios)
}

/** Returns the first active scenario of the given names for this scope, consuming one use. */
export function takeScenario(id: string, names: ScenarioName[]): Scenario | undefined {
  const scope = getScope(id)
  const index = scope.scenarios.findIndex((scenario) => names.includes(scenario.name))
  if (index === -1) return undefined
  const scenario = scope.scenarios[index]
  if (scenario.times !== undefined) {
    scenario.times -= 1
    if (scenario.times <= 0) scope.scenarios.splice(index, 1)
  }
  return scenario
}

export function activeScopeCount(): number {
  return scopes().size
}
