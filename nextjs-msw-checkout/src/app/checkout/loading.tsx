export default function CheckoutLoading() {
  return (
    <section className="card" aria-busy="true" aria-label="Loading checkout">
      <h1>Checkout</h1>
      <p className="muted">Loading your cart…</p>
      <span className="skeleton w90" />
      <span className="skeleton w60" />
    </section>
  )
}
