export interface Product {
  sku: string
  name: string
  description: string
  price: number
  stock: number
  category: string
}

export interface CartItem {
  sku: string
  name: string
  unitPrice: number
  quantity: number
}

export interface Cart {
  id: string
  items: CartItem[]
  subtotal: number
}

export interface ShippingOption {
  id: 'standard' | 'express'
  label: string
  price: number
  eta: string
}

export interface ShippingQuote {
  postalCode: string
  options: ShippingOption[]
}

export interface Charge {
  id: string
  amount: number
  last4: string
}

export interface Order {
  id: string
  chargeId: string
  items: CartItem[]
  shipping: { name: string; email: string; address: string; postalCode: string; option: ShippingOption }
  total: number
  status: 'confirmed'
  placedAt: string
}

export interface ApiErrorBody {
  error: string
  message: string
  sku?: string
}
