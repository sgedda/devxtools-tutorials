import { expect, RECORDING, signIn, T, test, USER } from './fixtures'

/**
 * One short recording per journey step, for the tutorial. Same assertions as the specs,
 * just paced for a human. Runs only with RECORD_CLIPS=1 (npm run record:web).
 */
test.skip(!RECORDING, 'recording only: npm run record:web')
const slug = (description: string) => ({ tag: '@clip', annotation: { type: 'slug', description } })

test('step 1: sign in with the mock scenario from the URL', slug('rn-e2e-step-1-sign-in'), async ({ page, pace, clipStart }) => {
  await page.goto('/?mockScenario=default')
  await expect(page.getByTestId(T.scenarioLabel)).toHaveText('API: mock · scenario: default')
  clipStart()
  await pace(1600)
  await page.getByTestId(T.emailInput).pressSequentially(USER.email, { delay: 40 })
  await page.getByTestId(T.passwordInput).pressSequentially(USER.password, { delay: 40 })
  await pace(400)
  await page.getByTestId(T.signInButton).click()
  await expect(page.getByTestId(T.catalogScreen)).toBeVisible()
  await expect(page.getByText('Welcome back, Maya.')).toBeVisible()
  await pace(2300)
})

test('step 2: add products by shared testID', slug('rn-e2e-step-2-add-to-cart'), async ({ page, pace, clipStart }) => {
  await signIn(page)
  await expect(page.getByTestId(T.product('NW-KBD-01'))).toBeVisible()
  clipStart()
  await pace(1600)
  await page.getByTestId(T.addToCart('NW-KBD-01')).click()
  await pace()
  await page.getByTestId(T.addToCart('NW-DOCK-03')).click()
  await expect(page.getByTestId(T.cartButton)).toHaveText('View cart (2)')
  await pace(2300)
})

test('step 3: check out and see the confirmation', slug('rn-e2e-step-3-checkout'), async ({ page, pace, clipStart }) => {
  await signIn(page)
  await page.getByTestId(T.addToCart('NW-KBD-01')).click()
  await page.getByTestId(T.addToCart('NW-DOCK-03')).click()
  await expect(page.getByTestId(T.cartButton)).toHaveText('View cart (2)')
  clipStart()
  await pace(1400)
  await page.getByTestId(T.cartButton).click()
  await expect(page.getByTestId(T.cartTotal)).toHaveText('$218.00')
  await pace(1000)
  await page.getByTestId(T.placeOrderButton).click()
  await expect(page.getByTestId(T.orderId)).toHaveText('Order NW-1001 confirmed')
  await expect(page.getByText('2 items · $218.00 charged')).toBeVisible()
  await pace(2600)
})

test('step 4: a declined card via ?mockScenario=', slug('rn-e2e-step-4-declined-card'), async ({ page, pace, clipStart }) => {
  await signIn(page, 'payment-declined')
  await page.getByTestId(T.addToCart('NW-HDPHN-02')).click()
  clipStart()
  await pace(1400)
  await page.getByTestId(T.cartButton).click()
  await expect(page.getByTestId(T.cartTotal)).toHaveText('$249.00')
  await pace(900)
  await page.getByTestId(T.placeOrderButton).click()
  await expect(page.getByTestId(T.checkoutError)).toHaveText('Your card was declined. Nothing was charged.')
  await pace(2800)
})

test('step 5: the same build against the HTTP mock server', slug('rn-e2e-step-5-http-mode'), async ({ page, pace, clipStart }) => {
  // dist-web-http (EXPO_PUBLIC_API_MODE=http) is served on :8082 and calls mock-server on :4010.
  await page.goto('http://127.0.0.1:8082/')
  await expect(page.getByTestId(T.scenarioLabel)).toHaveText('API: http · scenario: default')
  clipStart()
  await pace(1600)
  await page.getByTestId(T.emailInput).pressSequentially(USER.email, { delay: 30 })
  await page.getByTestId(T.passwordInput).fill(USER.password)
  await page.getByTestId(T.signInButton).click()
  await expect(page.getByTestId(T.apiMode)).toHaveText('API: http')
  await pace(800)
  await page.getByTestId(T.addToCart('NW-KBD-01')).click()
  await page.getByTestId(T.cartButton).click()
  await page.getByTestId(T.placeOrderButton).click()
  await expect(page.getByTestId(T.orderId)).toHaveText('Order NW-1001 confirmed')
  await pace(2400)
})
