import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import type { Api } from '../api/client'
import { ApiError, type Product } from '../api/types'
import { T } from '../testIDs'
import { colors, formatMoney, s } from '../theme'

interface Props {
  api: Api
  name: string
  cart: Record<string, number>
  onAdd: (product: Product) => void
  onOpenCart: (products: Product[]) => void
  onSignOut: () => void
}

export function CatalogScreen({ api, name, cart, onAdd, onOpenCart, onSignOut }: Props) {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.listProducts().then(setProducts, (e) => setError(e instanceof ApiError ? e.message : 'Could not load products.'))
  }, [api])

  const count = Object.values(cart).reduce((a, b) => a + b, 0)

  return (
    <View style={s.screen} testID={T.catalogScreen}>
      <Text style={s.h1}>Catalog</Text>
      <Text style={s.muted}>Welcome back, {name}.</Text>
      <View style={[s.row, { marginBottom: 16 }]}>
        <Text style={[s.pill, { marginBottom: 0 }]} testID={T.apiMode}>
          API: {api.mode}
        </Text>
        <Pressable testID={T.signOutButton} accessibilityRole="button" onPress={onSignOut} hitSlop={8}>
          <Text style={{ color: colors.muted, fontWeight: '600' }}>Sign out</Text>
        </Pressable>
      </View>
      {error ? (
        <View style={s.error}>
          <Text style={s.errorText}>{error}</Text>
        </View>
      ) : null}
      {!products && !error ? <ActivityIndicator size="large" color={colors.primary} /> : null}
      {products && products.length === 0 ? (
        <Text style={s.muted} testID={T.catalogEmpty}>
          No products yet.
        </Text>
      ) : null}
      <ScrollView style={{ flex: 1 }}>
        {products?.map((product) => (
          <View key={product.sku} style={s.card} testID={T.product(product.sku)}>
            <View style={s.row}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{product.name}</Text>
                <Text style={{ color: colors.muted, marginTop: 2 }}>{product.description}</Text>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 8 }}>{formatMoney(product.price)}</Text>
              </View>
              <Pressable testID={T.addToCart(product.sku)} accessibilityRole="button" style={[s.secondaryButton, { paddingHorizontal: 16 }]} onPress={() => onAdd(product)}>
                <Text style={s.secondaryText}>{cart[product.sku] ? `Added (${cart[product.sku]})` : 'Add'}</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </ScrollView>
      <Pressable testID={T.cartButton} accessibilityRole="button" style={[s.button, count === 0 && s.buttonDisabled]} disabled={count === 0} onPress={() => onOpenCart(products ?? [])}>
        <Text style={s.buttonText}>View cart ({count})</Text>
      </Pressable>
    </View>
  )
}
