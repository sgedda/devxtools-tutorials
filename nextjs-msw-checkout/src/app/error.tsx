'use client'

/**
 * Error boundary for every page under the root layout. In production builds Next.js hides the server error
 * message from the browser, so we show a friendly message plus the digest for support.
 */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = typeof error === 'object' && error && 'digest' in error ? String(error.digest) : undefined
  return (
    <section className="card error-state" role="alert">
      <div className="error-icon" aria-hidden="true">!</div>
      <h1>We couldn&apos;t load this page</h1>
      <p>The commerce API didn&apos;t answer. Your cart is safe; try again in a moment.</p>
      {digest && <p className="muted small">Error reference: {digest}</p>}
      <button type="button" className="primary" onClick={() => retry()}>
        Try again
      </button>
    </section>
  )
}
