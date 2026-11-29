import { apiFetch, catalogFetchInit } from '@/lib/api'
import { formatMoney } from '@/lib/money'
import type { Product } from '@/lib/types'

/**
 * Step 1: a Server Component that fetches from the upstream API on the server.
 * The browser never makes this request, so only MSW's Node server can mock it.
 */
export default async function CatalogPage() {
  const { products } = await apiFetch<{ products: Product[] }>('/catalog/products', catalogFetchInit())

  return (
    <section>
      <div className="page-head">
        <h1>Catalog</h1>
        <p className="muted">{products.length} products · rendered on the server from the commerce API</p>
      </div>
      <ul className="grid" aria-label="Products">
        {products.map((product) => (
          <li key={product.sku} className="card product" data-sku={product.sku}>
            <div className="product-top">
              <span className="category">{product.category}</span>
              <span className={`stock ${product.stock <= 5 ? 'low' : ''}`} data-testid="stock">
                {product.stock} in stock
              </span>
            </div>
            <h2>{product.name}</h2>
            <p className="muted small">{product.description}</p>
            <div className="product-bottom">
              <span className="price">{formatMoney(product.price)}</span>
              <span className="sku">{product.sku}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
