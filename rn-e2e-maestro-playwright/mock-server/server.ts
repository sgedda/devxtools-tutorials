/**
 * Local mock server for EXPO_PUBLIC_API_MODE=http, on http://127.0.0.1:4010.
 * Same fake backend as the in-app mock (src/api/backend.ts), served over real HTTP, so
 * the native networking stack and the emulator's 10.0.2.2 host alias get exercised.
 *
 *   node mock-server/server.ts        (Node 22.18+ runs TypeScript by stripping types)
 */
import { createServer } from 'node:http'
import { isScenario, listProducts, login, placeOrder } from '../src/api/backend.ts'

const PORT = Number(process.env.MOCK_PORT ?? 4010)
const HOST = process.env.MOCK_HOST ?? '0.0.0.0'

const server = createServer(async (req, res) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Scenario',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  }
  if (req.method === 'OPTIONS') return res.writeHead(204, cors).end()

  const header = req.headers['x-scenario']
  const scenario = isScenario(header) ? header : 'default'
  let raw = ''
  for await (const chunk of req) raw += chunk
  const body = raw ? JSON.parse(raw) : {}

  const result =
    req.method === 'POST' && req.url === '/login'
      ? login(body.email ?? '', body.password ?? '')
      : req.method === 'GET' && req.url === '/products'
        ? listProducts(scenario)
        : req.method === 'POST' && req.url === '/orders'
          ? placeOrder(body.lines ?? [], scenario)
          : { status: 404, body: { error: 'not_found', message: `No route for ${req.method} ${req.url}` } }

  console.log(`${req.method} ${req.url} [${scenario}] -> ${result.status}`)
  res.writeHead(result.status, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify(result.body))
})

server.listen(PORT, HOST, () => console.log(`mock server on http://${HOST}:${PORT}`))
