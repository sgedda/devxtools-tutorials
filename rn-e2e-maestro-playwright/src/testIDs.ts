/**
 * testIDs shared by both runners. Playwright imports this file; the Maestro flows in
 * .maestro/ use the same strings (YAML can't import, so keep them in sync by hand).
 * React Native Web renders `testID` as `data-testid`, so `page.getByTestId()` works as is.
 */
export const T = {
  loginScreen: 'login-screen',
  emailInput: 'email-input',
  passwordInput: 'password-input',
  signInButton: 'sign-in-button',
  loginError: 'login-error',
  catalogScreen: 'catalog-screen',
  catalogEmpty: 'catalog-empty',
  product: (sku: string) => `product-${sku}`,
  addToCart: (sku: string) => `add-${sku}`,
  cartButton: 'cart-button',
  cartScreen: 'cart-screen',
  cartTotal: 'cart-total',
  placeOrderButton: 'place-order-button',
  checkoutError: 'checkout-error',
  confirmationScreen: 'confirmation-screen',
  orderId: 'order-id',
  apiMode: 'api-mode',
  scenarioLabel: 'scenario-label',
  signOutButton: 'sign-out-button',
} as const
