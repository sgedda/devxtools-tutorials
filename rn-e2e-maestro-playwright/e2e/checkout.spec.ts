import { expect, signIn, T, test } from './fixtures'

/**
 * The journey, step for step the same as .maestro/checkout.yaml:
 * sign in → add two products → cart total → place order → confirmation.
 */
test('signs in, orders two products and sees the confirmation', async ({ page, pace }) => {
  await signIn(page)
  await expect(page.getByText('Welcome back, Maya.')).toBeVisible()
  await expect(page.getByTestId(T.product('NW-KBD-01'))).toContainText('Mechanical keyboard')
  await pace()

  await page.getByTestId(T.addToCart('NW-KBD-01')).click()
  await page.getByTestId(T.addToCart('NW-DOCK-03')).click()
  await expect(page.getByTestId(T.cartButton)).toHaveText('View cart (2)')
  await pace()

  await page.getByTestId(T.cartButton).click()
  await expect(page.getByTestId(T.cartScreen)).toBeVisible()
  await expect(page.getByTestId(T.cartTotal)).toHaveText('$218.00')
  await pace()

  await page.getByTestId(T.placeOrderButton).click()
  await expect(page.getByTestId(T.orderId)).toHaveText('Order NW-1001 confirmed')
  await expect(page.getByText('2 items · $218.00 charged')).toBeVisible()
  await pace(1200)
})

test('the API mode pill shows which side of the seam answered', async ({ page }, testInfo) => {
  await signIn(page)
  await expect(page.getByTestId(T.apiMode)).toHaveText(testInfo.project.name === 'web-http' ? 'API: http' : 'API: mock')
})

test('the session survives a reload; each test still starts signed out', async ({ page }) => {
  // A fresh browser context per test is Playwright's equivalent of Maestro's clearState.
  await page.goto('/')
  await expect(page.getByTestId(T.loginScreen)).toBeVisible()
  await signIn(page)
  await page.reload()
  await expect(page.getByTestId(T.catalogScreen)).toBeVisible()
  await page.getByTestId(T.signOutButton).click()
  await expect(page.getByTestId(T.loginScreen)).toBeVisible()
})

test('a ?mockScenario= URL parameter reaches the app', async ({ page }) => {
  await page.goto('/?mockScenario=payment-declined')
  await expect(page.getByTestId(T.scenarioLabel)).toContainText('scenario: payment-declined')
})
