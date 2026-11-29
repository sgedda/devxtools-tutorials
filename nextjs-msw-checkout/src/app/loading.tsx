/** Shown while the catalog's server-side fetch is in flight (Suspense boundary for the page). */
export default function CatalogLoading() {
  return (
    <section aria-busy="true" aria-label="Loading catalog">
      <div className="page-head">
        <h1>Catalog</h1>
        <p className="muted">Loading products from the commerce API…</p>
      </div>
      <div className="grid">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="card product skeleton-card" data-testid="product-skeleton">
            <span className="skeleton w60" />
            <span className="skeleton w90" />
            <span className="skeleton w40" />
          </div>
        ))}
      </div>
    </section>
  )
}
