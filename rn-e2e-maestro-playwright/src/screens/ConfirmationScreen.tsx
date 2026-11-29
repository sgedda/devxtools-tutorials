import { Pressable, Text, View } from 'react-native'
import type { Order } from '../api/types'
import { T } from '../testIDs'
import { colors, formatMoney, s } from '../theme'

export function ConfirmationScreen({ order, onDone }: { order: Order; onDone: () => void }) {
  return (
    <View style={s.screen} testID={T.confirmationScreen}>
      <View style={[s.card, { alignItems: 'center', paddingVertical: 28 }]}>
        <Text style={{ fontSize: 40, color: colors.success, marginBottom: 8 }}>✓</Text>
        <Text style={[s.h1, { textAlign: 'center' }]} testID={T.orderId}>
          Order {order.id} confirmed
        </Text>
        <Text style={[s.muted, { textAlign: 'center', marginBottom: 0 }]}>
          {order.items} items · {formatMoney(order.total)} charged
        </Text>
      </View>
      <Pressable accessibilityRole="button" style={s.secondaryButton} onPress={onDone}>
        <Text style={s.secondaryText}>Back to catalog</Text>
      </Pressable>
    </View>
  )
}
