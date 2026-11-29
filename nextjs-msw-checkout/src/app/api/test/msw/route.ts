/**
 * TEST-ONLY control endpoint for the Node-side MSW server.
 * Playwright can't call server.use() (MSW runs inside the Next.js process), so tests
 * register named scenarios here. It returns 404 unless MSW_ENABLED=true.
 *
 *   POST   /api/test/msw  { testId, scenarios: [{ name, times?, sku?, delayMs? }], scope?: 'test' | 'global' }
 *   DELETE /api/test/msw?testId=…            reset that test's mock state and scenarios
 *   DELETE /api/test/msw?scope=global        server.resetHandlers() (naive global overrides)
 */
import { serverMswEnabled } from '@/lib/config'
import { getMockServer } from '@/mocks/node'
import { globalScenarioHandler, scenarioTargets } from '@/mocks/scenarios'
import { addScenarios, resetScope, type Scenario } from '@/mocks/scope'

const notFound = () => new Response('Not found', { status: 404 })

export async function POST(request: Request) {
  if (!serverMswEnabled()) return notFound()
  const body = (await request.json()) as { testId?: string; scenarios?: Scenario[]; scope?: 'test' | 'global' }
  const scenarios = (body.scenarios ?? []).filter((s) => s.name in scenarioTargets)
  if (scenarios.length === 0) return Response.json({ error: 'no valid scenarios' }, { status: 400 })

  if (body.scope === 'global') {
    // The naive pattern: affects every request from every test (see e2e/extras/isolation.spec.ts).
    const server = getMockServer()
    if (!server) return Response.json({ error: 'MSW server not running' }, { status: 503 })
    server.use(...scenarios.map(globalScenarioHandler))
    return Response.json({ scope: 'global', scenarios })
  }

  if (!body.testId) return Response.json({ error: 'testId is required' }, { status: 400 })
  addScenarios(body.testId, scenarios)
  return Response.json({ scope: 'test', testId: body.testId, scenarios })
}

export async function DELETE(request: Request) {
  if (!serverMswEnabled()) return notFound()
  const url = new URL(request.url)
  if (url.searchParams.get('scope') === 'global') {
    getMockServer()?.resetHandlers()
    return new Response(null, { status: 204 })
  }
  const testId = url.searchParams.get('testId')
  if (!testId) return Response.json({ error: 'testId is required' }, { status: 400 })
  resetScope(testId)
  return new Response(null, { status: 204 })
}
