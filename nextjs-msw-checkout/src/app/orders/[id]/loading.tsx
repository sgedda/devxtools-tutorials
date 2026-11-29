export default function OrderLoading() {
  return (
    <section className="card confirmation" aria-busy="true" aria-label="Loading order">
      <p className="muted">Confirming your order…</p>
      <span className="skeleton w60" />
    </section>
  )
}
