import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // create-next-app 16 defaults: Cache Components and Partial Prefetching.
  cacheComponents: true,
  partialPrefetching: true,
  // Separate output folders let the mocked, unmocked and testmode servers run side by side.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Load MSW from node_modules at runtime instead of bundling it into server chunks.
  // Bundled into a page's SSR chunk, `msw/node` fails to evaluate under Turbopack dev
  // ("The "path" argument must be of type string … Received an instance of URL").
  serverExternalPackages: ['msw'],
  env: {
    // The browser needs to know whether to start MSW's service worker. Inlined at build time.
    NEXT_PUBLIC_MSW_ENABLED: process.env.MSW_ENABLED === 'true' ? 'true' : 'false',
  },
  // Only needed for `--webpack` builds. Webpack resolves the browser-only `import('msw/browser')`
  // in src/mocks/browser-ready.ts for the server bundle too, where MSW's exports map it to
  // `null` ("Package path ./browser is not exported"). Turbopack doesn't. See FINDINGS.md.
  // `turbopack: {}` tells `next build`/`next dev` (Turbopack by default) that this webpack-only
  // hook is intentional; without it Next 16 refuses to build.
  turbopack: {},
  webpack(config, { isServer }) {
    if (isServer) config.resolve.alias = { ...config.resolve.alias, 'msw/browser': false }
    return config
  },
  // Only for e2e/extras/testmode.spec.ts: Next's experimental Playwright test proxy.
  // Spread in only when used, so other builds don't list it under "Experiments".
  experimental: process.env.NEXT_TEST_PROXY === 'true' ? { testProxy: true } : {},
}

export default nextConfig
