/**
 * Next.js calls register() once per server instance, before it handles requests.
 * This is where MSW's Node server starts, so it intercepts fetches made by
 * Server Components, Server Actions and Route Handlers.
 */
export async function register() {
  // Only the Node.js runtime: msw/node can't run in the Edge runtime (and doesn't need to:
  // this app has no Edge routes). The dynamic import keeps msw out of the Edge bundle.
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.MSW_ENABLED === 'true') {
    const { startMockServer } = await import('./mocks/node')
    startMockServer()
  }
}
