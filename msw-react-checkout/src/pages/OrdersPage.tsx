import { useEffect, useState } from 'react'
import { ApiError, fetchOrders, type OrdersQuery } from '../api/client'
import type { OrdersPage as OrdersResult, OrderStatus } from '../api/types'
import { StatusBadge } from '../components/StatusBadge'
import { formatMoney } from '../cart'

type State =
  | { kind: 'loading' }
  | { kind: 'error'; error: ApiError }
  | { kind: 'ready'; result: OrdersResult }

const statusOptions: Array<{ value: OrderStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
]

/** Keep filters in the URL so a filtered view can be shared and survives reloads. */
function readQuery(): OrdersQuery {
  const params = new URLSearchParams(window.location.search)
  return {
    q: params.get('q') ?? '',
    status: (params.get('status') as OrdersQuery['status']) ?? 'all',
    page: Number(params.get('page') ?? '1') || 1,
  }
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return debounced
}

export function OrdersPage() {
  const [query, setQuery] = useState<OrdersQuery>(readQuery)
  const [searchText, setSearchText] = useState(query.q)
  const debouncedSearch = useDebounced(searchText, 300)
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(1)

  useEffect(() => {
    setQuery((current) => (current.q === debouncedSearch ? current : { ...current, q: debouncedSearch, page: 1 }))
  }, [debouncedSearch])

  useEffect(() => {
    const params = new URLSearchParams()
    if (query.q) params.set('q', query.q)
    if (query.status !== 'all') params.set('status', query.status)
    if (query.page > 1) params.set('page', String(query.page))
    const search = params.size ? `?${params}` : ''
    history.replaceState(null, '', `/orders${search}`)

    const controller = new AbortController()
    setState({ kind: 'loading' })
    fetchOrders(query, controller.signal)
      .then((result) => setState({ kind: 'ready', result }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({
          kind: 'error',
          error: error instanceof ApiError ? error : new ApiError(0, 'unknown', 'Something went wrong.'),
        })
      })
    return () => controller.abort()
  }, [query, attempt])

  const hasFilters = query.q !== '' || query.status !== 'all'

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h1>Orders</h1>
          <p className="muted">Track and manage every order placed through your storefront.</p>
        </div>
      </div>

      <div className="toolbar">
        <input
          type="search"
          className="search"
          placeholder="Search by order #, customer or email"
          aria-label="Search orders"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
        />
        <select
          aria-label="Filter by status"
          value={query.status}
          onChange={(event) => setQuery({ ...query, status: event.target.value as OrdersQuery['status'], page: 1 })}
        >
          {statusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {state.kind === 'error' ? (
        <div className="error-state" role="alert">
          <div className="error-icon" aria-hidden="true">!</div>
          <h2>{state.error.isUnreachable ? "Can't reach the orders API" : 'Orders failed to load'}</h2>
          <p>{state.error.message}</p>
          <p className="muted small">
            GET /api/orders · {state.error.status === 0 ? 'no response' : `HTTP ${state.error.status}`} · attempt {attempt}
          </p>
          <button type="button" className="primary" onClick={() => setAttempt((n) => n + 1)}>
            Retry
          </button>
        </div>
      ) : (
        <OrdersTable state={state} />
      )}

      {state.kind === 'ready' && state.result.total === 0 && (
        <div className="empty-state" data-testid="orders-empty">
          <h2>No orders match your filters</h2>
          <p className="muted">Try a different search term or status.</p>
          {hasFilters && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setSearchText('')
                setQuery({ q: '', status: 'all', page: 1 })
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {state.kind === 'ready' && state.result.total > 0 && (
        <footer className="pagination">
          <span className="muted" data-testid="results-summary">
            Showing {(state.result.page - 1) * state.result.pageSize + 1}–
            {Math.min(state.result.page * state.result.pageSize, state.result.total)} of {state.result.total} {state.result.total === 1 ? 'order' : 'orders'}
          </span>
          <div className="pager">
            <button
              type="button"
              className="secondary"
              disabled={state.result.page <= 1}
              onClick={() => setQuery({ ...query, page: query.page - 1 })}
            >
              Previous
            </button>
            <span className="page-label">
              Page {state.result.page} of {state.result.totalPages}
            </span>
            <button
              type="button"
              className="secondary"
              disabled={state.result.page >= state.result.totalPages}
              onClick={() => setQuery({ ...query, page: query.page + 1 })}
            >
              Next
            </button>
          </div>
        </footer>
      )}
    </section>
  )
}

function OrdersTable({ state }: { state: Exclude<State, { kind: 'error' }> }) {
  if (state.kind === 'ready' && state.result.total === 0) return null
  return (
    <table className="orders" aria-busy={state.kind === 'loading'}>
      <thead>
        <tr>
          <th>Order</th>
          <th>Customer</th>
          <th>Placed</th>
          <th className="num">Items</th>
          <th className="num">Total</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {state.kind === 'loading'
          ? Array.from({ length: 6 }, (_, index) => (
              <tr key={index} className="skeleton-row" data-testid="skeleton-row">
                {Array.from({ length: 6 }, (__, cell) => (
                  <td key={cell}>
                    <span className="skeleton" />
                  </td>
                ))}
              </tr>
            ))
          : state.result.orders.map((order) => (
              <tr key={order.id}>
                <td className="mono">{order.id}</td>
                <td>
                  <div className="customer">{order.customer}</div>
                  <div className="muted small">{order.email}</div>
                </td>
                <td>{new Date(order.placedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                <td className="num">{order.items}</td>
                <td className="num">{formatMoney(order.total)}</td>
                <td>
                  <StatusBadge status={order.status} />
                </td>
              </tr>
            ))}
      </tbody>
    </table>
  )
}
