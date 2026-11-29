export interface Product {
  sku: string
  name: string
  description: string
  price: number
}

export interface Session {
  token: string
  name: string
}

export interface OrderLine {
  sku: string
  quantity: number
}

export interface Order {
  id: string
  total: number
  items: number
}

/** Named, deterministic backend states. Picked per run, not per request. */
export type Scenario = 'default' | 'empty-catalog' | 'payment-declined'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}
