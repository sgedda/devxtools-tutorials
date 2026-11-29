import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'
import { TEST_ID_COOKIE } from '../../src/lib/config'
import type { Scenario } from '../../src/mocks/scope'

export { expect }
export const RECORDING = Boolean(process.env.RECORD_CLIPS)
/**
 * MSW_ISOLATION=global switches the fixture to the NAIVE pattern, for FINDINGS.md only:
 * no test id (one shared mock database) and overrides via server.use()/resetHandlers().
 * Run the suite with several workers in that mode and tests break each other.
 */
const NAIVE = process.env.MSW_ISOLATION === 'global'

export interface MockApi {
  /** This test's id. Every request from this test's browser carries it (cookie). */
  readonly testId: string
  /** Register per-test overrides in the Next.js server's MSW handlers. */
  use: (...scenarios: Scenario[]) => Promise<void>
  /** Drop this test's overrides and reset its mock database. Also runs after every test. */
  reset: () => Promise<void>
}

interface Fixtures {
  mockApi: MockApi
  /** Pause so a viewer can read the screen. A no-op unless recording clips. */
  pace: (ms?: number) => Promise<void>
  /** Internal: saves `@clip` recordings. Runs automatically. */
  clip: void
}

export const test = base.extend<Fixtures>({
  /**
   * MSW runs inside the Next.js server, shared by every Playwright worker. So instead of
   * `server.use()`, each test gets an id; the app forwards it to the upstream API as a
   * header, and the handlers keep a separate database and override list per id.
   */
  mockApi: [
    async ({ context, request, baseURL }, use, testInfo) => {
      const testId = `${process.env.PW_RUN_ID ?? 'run'}-${testInfo.testId}-r${testInfo.retry}`
      if (!NAIVE) await context.addCookies([{ name: TEST_ID_COOKIE, value: testId, url: baseURL! }])

      const api: MockApi = {
        testId,
        async use(...scenarios) {
          const scope = NAIVE ? 'global' : 'test'
          const response = await request.post('/api/test/msw', { data: { testId, scenarios, scope } })
          expect(response.status(), await response.text()).toBe(200)
        },
        async reset() {
          await request.delete(NAIVE ? '/api/test/msw?scope=global' : `/api/test/msw?testId=${encodeURIComponent(testId)}`)
        },
      }
      await use(api)
      await api.reset()
    },
    { auto: true },
  ],

  pace: async ({ page }, use) => {
    await use(async (ms = 900) => {
      if (RECORDING) await page.waitForTimeout(ms)
    })
  },

  clip: [
    async ({ page }, use, testInfo) => {
      const startedAt = Date.now()
      // Trim the blank frames before the first page commits. Not `load`: with streaming,
      // `load` fires only after the Suspense content arrives, which would cut the skeleton.
      let firstPaintAt: number | null = null
      const onNavigated = (frame: import('@playwright/test').Frame) => {
        if (frame !== page.mainFrame() || frame.url() === 'about:blank') return
        firstPaintAt = Date.now()
        page.off('framenavigated', onNavigated)
      }
      page.on('framenavigated', onNavigated)

      await use()

      const video = page.video()
      if (!RECORDING || !video || !testInfo.tags.includes('@clip')) return
      const slug = path.basename(testInfo.file, '.spec.ts')
      const outDir = path.join(testInfo.project.outputDir, 'clips')
      await mkdir(outDir, { recursive: true })
      await page.close()
      await video.saveAs(path.join(outDir, `${slug}.webm`))
      const trimStart = firstPaintAt ? Math.max(0, (firstPaintAt - startedAt) / 1000 + 0.25) : 0.5
      await writeFile(path.join(outDir, `${slug}.json`), JSON.stringify({ slug, trimStart }, null, 2))
    },
    { auto: true },
  ],
})

export const CARD = '4242 4242 4242 4242'

/** Fill the checkout form and wait for the browser-side shipping quote. */
export async function fillCheckout(page: Page, { postalCode = '111 34' } = {}): Promise<void> {
  await page.getByLabel('Street address').fill('Sveavägen 44')
  await page.getByLabel('Postal code').pressSequentially(postalCode, { delay: RECORDING ? 40 : 0 })
  await expect(page.getByRole('radio', { name: /Standard/ })).toBeChecked()
  await page.getByLabel('Card number').pressSequentially(CARD, { delay: RECORDING ? 20 : 0 })
}
