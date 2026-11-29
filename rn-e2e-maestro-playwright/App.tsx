import { StatusBar } from 'expo-status-bar'
import { useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import { createApi } from './src/api/client'
import type { Order, Product, Session } from './src/api/types'
import { readScenario } from './src/scenario'
import { CartScreen } from './src/screens/CartScreen'
import { CatalogScreen } from './src/screens/CatalogScreen'
import { ConfirmationScreen } from './src/screens/ConfirmationScreen'
import { LoginScreen } from './src/screens/LoginScreen'
import { clearSession, loadSession, saveSession } from './src/session'
import { colors } from './src/theme'

type Route = { name: 'login' } | { name: 'catalog' } | { name: 'cart'; products: Product[] } | { name: 'confirmation'; order: Order }

export default function App() {
  // One scenario per app launch: a Maestro launch argument or a ?scenario= URL parameter.
  const scenario = useMemo(() => readScenario(), [])
  const api = useMemo(() => createApi(scenario), [scenario])
  const [route, setRoute] = useState<Route | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [cart, setCart] = useState<Record<string, number>>({})

  // Restore a saved session (skips the login screen), unless the app data was cleared.
  useEffect(() => {
    loadSession().then((saved) => {
      setSession(saved)
      setRoute(saved ? { name: 'catalog' } : { name: 'login' })
    })
  }, [])

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="dark" />
      {route?.name === 'login' && (
        <LoginScreen
          api={api}
          scenario={scenario}
          onSignedIn={(next) => {
            setSession(next)
            void saveSession(next)
            setRoute({ name: 'catalog' })
          }}
        />
      )}
      {route?.name === 'catalog' && session && (
        <CatalogScreen
          api={api}
          name={session.name}
          cart={cart}
          onAdd={(product) => setCart((c) => ({ ...c, [product.sku]: (c[product.sku] ?? 0) + 1 }))}
          onOpenCart={(products) => setRoute({ name: 'cart', products })}
          onSignOut={() => {
            void clearSession()
            setSession(null)
            setCart({})
            setRoute({ name: 'login' })
          }}
        />
      )}
      {route?.name === 'cart' && (
        <CartScreen
          api={api}
          products={route.products}
          cart={cart}
          onBack={() => setRoute({ name: 'catalog' })}
          onOrdered={(order) => {
            setCart({})
            setRoute({ name: 'confirmation', order })
          }}
        />
      )}
      {route?.name === 'confirmation' && <ConfirmationScreen order={route.order} onDone={() => setRoute({ name: 'catalog' })} />}
    </View>
  )
}
