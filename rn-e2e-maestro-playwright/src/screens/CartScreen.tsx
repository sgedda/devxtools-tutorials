import { useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import type { Api } from '../api/client'
import { ApiError, type Order, type Product } from '../api/types'
import { T } from '../testIDs'
import { colors, formatMoney, s } from '../theme'

interface Props {
  api: Api
  products: Product[]
  cart: Record<string, number>
  onBack: () => void
  onOrdered: (order: Order) => void
}

export function CartScreen({ api, products, cart, onBack, onOrdered }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const lines = Object.entries(cart).map(([sku, quantity]) => ({ sku, quantity }))
  const total = lines.reduce((sum, line) => sum + (products.find((p) => p.sku === line.sku)?.price ?? 0) * line.quantity, 0)

  async function placeOrder() {
    setBusy(true)
    setError(null)
    try {
      onOrdered(await api.placeOrder(lines))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not place the order.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={s.screen} testID={T.cartScreen}>
      <Text style={s.h1}>Your cart</Text>
      <Text style={s.muted}>Check the order, then pay.</Text>
      {error ? (
        <View style={s.error} testID={T.checkoutError}>
          <Text style={s.errorText}>{error}</Text>
        </View>
      ) : null}
      <View style={s.card}>
        {lines.map((line) => {
          const product = products.find((p) => p.sku === line.sku)
          return (
            <View key={line.sku} style={[s.row, { paddingVertical: 6 }]}>
              <Text style={{ color: colors.text, fontSize: 15 }}>
                {product?.name} × {line.quantity}
              </Text>
              <Text style={{ color: colors.text, fontSize: 15 }}>{formatMoney((product?.price ?? 0) * line.quantity)}</Text>
            </View>
          )
        })}
        <View style={[s.row, { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8, paddingTop: 10 }]}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>Total</Text>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }} testID={T.cartTotal}>
            {formatMoney(total)}
          </Text>
        </View>
      </View>
      <Pressable testID={T.placeOrderButton} accessibilityRole="button" style={[s.button, busy && s.buttonDisabled, { marginBottom: 12 }]} onPress={placeOrder} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Place order</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" style={s.secondaryButton} onPress={onBack}>
        <Text style={s.secondaryText}>Back to catalog</Text>
      </Pressable>
    </View>
  )
}
