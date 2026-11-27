export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled'

export interface User {
  id: string
  name: string
  email: string
  company: string
}

export interface Order {
  id: string
  customer: string
  email: string
  placedAt: string
  items: number
  total: number
  status: OrderStatus
}

export interface OrdersPage {
  orders: Order[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface CartItem {
  sku: string
  name: string
  variant: string
  unitPrice: number
  quantity: number
}

export interface ShippingDetails {
  fullName: string
  email: string
  address: string
  city: string
  postalCode: string
}

export interface CheckoutRequest {
  idempotencyKey: string
  items: Array<Pick<CartItem, 'sku' | 'quantity'>>
  shipping: ShippingDetails
  payment: { brand: string; last4: string }
}

export interface CheckoutConfirmation {
  orderId: string
  total: number
  items: number
  estimatedDelivery: string
}

/** Shape of every error body the API returns. */
export interface ApiErrorBody {
  error: string
  message: string
  sku?: string
  available?: number
}
