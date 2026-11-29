import { apiFetch } from '@/lib/api'
import type { Cart } from '@/lib/types'
import { CheckoutForm } from './CheckoutForm'

export default async function CheckoutPage() {
  const cart = await apiFetch<Cart>('/carts/current')
  return <CheckoutForm cart={cart} />
}
