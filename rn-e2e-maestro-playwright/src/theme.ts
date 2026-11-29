import { StyleSheet } from 'react-native'

export const colors = {
  bg: '#f5f6fa',
  card: '#ffffff',
  text: '#111827',
  muted: '#6b7280',
  border: '#e5e7eb',
  primary: '#2563eb',
  primaryText: '#ffffff',
  danger: '#b91c1c',
  dangerBg: '#fef2f2',
  success: '#047857',
}

export const formatMoney = (value: number) => `$${value.toFixed(2)}`

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20, paddingTop: 56, paddingBottom: 24, width: '100%', maxWidth: 560, alignSelf: 'center' },
  h1: { fontSize: 28, fontWeight: '700', color: colors.text, marginBottom: 4 },
  muted: { fontSize: 15, color: colors.muted, marginBottom: 20 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 6 },
  input: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.text, marginBottom: 16 },
  button: { backgroundColor: colors.primary, borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: colors.primaryText, fontSize: 16, fontWeight: '700' },
  secondaryButton: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  secondaryText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  card: { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 16, marginBottom: 12 },
  error: { backgroundColor: colors.dangerBg, borderColor: '#fecaca', borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 16 },
  errorText: { color: colors.danger, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { alignSelf: 'flex-start', backgroundColor: '#ede9fe', color: '#5b21b6', fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden', marginBottom: 16 },
})
