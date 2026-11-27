import { useEffect, useState, type MouseEvent } from 'react'
import { clearSession, loadSession, onSessionEvent, type Session } from './api/session'
import { CheckoutPage } from './pages/CheckoutPage'
import { OrdersPage } from './pages/OrdersPage'
import { SignInPage } from './pages/SignInPage'
import { navigate, useLocation } from './router'

export function App({ mocked }: { mocked: boolean }) {
  const location = useLocation()
  const [session, setSession] = useState<Session | null>(() => loadSession())
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(
    () =>
      onSessionEvent((event) => {
        if (event.type === 'refreshing') setRefreshing(true)
        if (event.type === 'refreshed') {
          setRefreshing(false)
          setNotice('Session renewed. You are still signed in.')
        }
        if (event.type === 'signed-in') setSession(event.session)
        if (event.type === 'signed-out') {
          setRefreshing(false)
          setSession(null)
          navigate(`/sign-in?reason=${event.reason}&next=${encodeURIComponent(location.pathname)}`, { replace: true })
        }
      }),
    [location.pathname],
  )

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  let path = location.pathname
  if (path === '/' || (path !== '/checkout' && path !== '/sign-in')) path = '/orders'
  if (!session && path !== '/sign-in') path = '/sign-in'

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">N</span>
          <span>Northwind Supply</span>
        </div>
        {session && (
          <nav className="tabs" aria-label="Main">
            <a href="/orders" className={path === '/orders' ? 'active' : ''} onClick={link('/orders')}>
              Orders
            </a>
            <a href="/checkout" className={path === '/checkout' ? 'active' : ''} onClick={link('/checkout')}>
              Checkout
            </a>
          </nav>
        )}
        <div className="topbar-right">
          <span className={`api-pill ${mocked ? 'mocked' : 'live'}`} title="Where /api requests go">
            {mocked ? 'API: MSW mocks' : 'API: live backend'}
          </span>
          {session && (
            <>
              <span className="user" data-testid="signed-in-user">{session.user.name}</span>
              <button type="button" className="link-button" onClick={() => clearSession('signed-out')}>
                Sign out
              </button>
            </>
          )}
        </div>
      </header>

      {refreshing && (
        <div className="session-banner" role="status">
          <span className="spinner" aria-hidden="true" />
          Session expired (401). Renewing your access token…
        </div>
      )}
      {notice && !refreshing && (
        <div className="session-banner success" role="status">
          {notice}
        </div>
      )}

      <main className="content">
        {path === '/sign-in' && <SignInPage reason={location.searchParams.get('reason')} next={location.searchParams.get('next')} />}
        {path === '/orders' && session && <OrdersPage />}
        {path === '/checkout' && session && <CheckoutPage session={session} />}
      </main>
    </div>
  )
}

function link(to: string) {
  return (event: MouseEvent) => {
    event.preventDefault()
    navigate(to)
  }
}
