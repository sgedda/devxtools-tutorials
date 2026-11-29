import { expect, signIn, T, test, USER } from './fixtures'

/** Same failure states as .maestro/payment-declined.yaml and .maestro/wrong-password.yaml. */
test('a declined card keeps the cart and shows the error', async ({ page, pace }) => {
  await signIn(page, 'payment-declined')
  await page.getByTestId(T.addToCart('NW-HDPHN-02')).click()
  await page.getByTestId(T.cartButton).click()
  await expect(page.getByTestId(T.cartTotal)).toHaveText('$249.00')
  await pace()
  await page.getByTestId(T.placeOrderButton).click()
  await expect(page.getByTestId(T.checkoutError)).toHaveText('Your card was declined. Nothing was charged.')
  await expect(page.getByTestId(T.cartTotal)).toHaveText('$249.00')
  await pace(1200)
})

test('a wrong password shows an inline error', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId(T.emailInput).fill(USER.email)
  await page.getByTestId(T.passwordInput).fill('not-the-password')
  await page.getByTestId(T.signInButton).click()
  await expect(page.getByTestId(T.loginError)).toHaveText('Wrong email or password.')
  await expect(page.getByTestId(T.catalogScreen)).toHaveCount(0)
})

test('an empty catalog shows the empty state', async ({ page }) => {
  await signIn(page, 'empty-catalog')
  await expect(page.getByTestId(T.catalogEmpty)).toHaveText('No products yet.')
  await expect(page.getByTestId(T.cartButton)).toBeDisabled()
})
