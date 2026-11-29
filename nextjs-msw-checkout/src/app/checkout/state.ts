export interface CheckoutValues {
  fullName: string
  email: string
  address: string
  postalCode: string
  shippingOption: 'standard' | 'express'
  cardNumber: string
  idempotencyKey: string
}

export type CheckoutState =
  | { status: 'idle' }
  | { status: 'error'; code: string; message: string; httpStatus: number; retryable: boolean }
