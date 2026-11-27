import { SESSION_STORAGE_KEY } from '../src/api/session'
import { expect, test } from './support/fixtures'

/**
 * Step 2 — authenticated requests and an expired session.
 *
 * The MSW handler for GET /api/orders answers `401 token_expired` for `at_expired_*`
 * tokens. The API client refreshes via POST /api/auth/refresh and replays the request.
 */
test.describe('expired access token', () => {
  test.use({ session: 'expired' })

  test('renews the session silently and loads the orders', { tag: '@clip' }, async ({ page, pace }) => {
    await page.goto('/orders')
    await pace(600)

    const banner = page.getByRole('status')
    await expect(banner).toHaveText('Session expired (401). Renewing your access token…')
    await expect(banner).toHaveText('Session renewed. You are still signed in.')

    await expect(page.getByRole('row', { name: /NW-10423/ })).toBeVisible()
    await expect(page.getByTestId('signed-in-user')).toHaveText('Maya Chen')

    const accessToken = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? '{}').accessToken as string,
      SESSION_STORAGE_KEY,
    )
    expect(accessToken).toMatch(/^at_live_/)
    await pace(1200)

    await test.step('later requests use the renewed token without another refresh', async () => {
      await page.getByRole('button', { name: 'Next' }).click()
      await expect(page.getByTestId('results-summary')).toHaveText('Showing 7–12 of 23 orders')
      await expect(page.getByText('Session expired (401)')).toHaveCount(0)
    })
    await pace(1500)
  })
})

test.describe('revoked refresh token', () => {
  test.use({ session: 'revoked' })

  test('redirects to sign-in and returns to the orders afterwards', async ({ page }) => {
    await page.goto('/orders')

    await expect(page).toHaveURL(/\/sign-in\?reason=expired/)
    await expect(page.getByRole('alert')).toContainText('Your session has ended')

    await page.getByLabel('Password').fill('correct-horse-battery')
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page).toHaveURL(/\/orders/)
    await expect(page.getByRole('row', { name: /NW-10423/ })).toBeVisible()
  })
})
