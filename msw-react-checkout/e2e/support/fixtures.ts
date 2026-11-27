import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'
import { SESSION_STORAGE_KEY, type Session } from '../../src/api/session'
import { demoUser } from '../../src/mocks/data'

export { expect }

export const RECORDING = Boolean(process.env.RECORD_CLIPS)

/** Which session the browser already has in localStorage when the test starts. */
export type SessionState = 'none' | 'valid' | 'expired' | 'revoked'

const sessions: Record<Exclude<SessionState, 'none'>, Session> = {
  valid: { accessToken: 'at_live_e2e', refreshToken: 'rt_e2e', user: demoUser },
  // Access token has expired, refresh token still works → silent renewal.
  expired: { accessToken: 'at_expired_e2e', refreshToken: 'rt_e2e', user: demoUser },
  // Both tokens are dead → the user has to sign in again.
  revoked: { accessToken: 'at_expired_e2e', refreshToken: 'rt_revoked', user: demoUser },
}

interface Fixtures {
  /** Option: set per file or per describe block with `test.use({ session: 'expired' })`. */
  session: SessionState
  /** Pause so a viewer can read the screen. A no-op unless recording clips. */
  pace: (ms?: number) => Promise<void>
  /** Internal: seeds the session and saves `@clip` recordings. Runs automatically. */
  setup: void
}

export const test = base.extend<Fixtures>({
  session: ['valid', { option: true }],

  pace: async ({ page }, use) => {
    await use(async (ms = 900) => {
      if (RECORDING) await page.waitForTimeout(ms)
    })
  },

  setup: [
    async ({ page, session }, use, testInfo) => {
      if (session !== 'none') {
        await page.addInitScript(
          ([key, value]) => {
            // Only seed once, so the app's own token refresh isn't undone on navigation.
            if (!sessionStorage.getItem('e2e-seeded')) {
              localStorage.setItem(key, value)
              sessionStorage.setItem('e2e-seeded', '1')
            }
          },
          [SESSION_STORAGE_KEY, JSON.stringify(sessions[session])] as const,
        )
      }

      // The video starts with a blank page; note when the app first painted so the encoder can trim it.
      const startedAt = Date.now()
      let firstPaintAt: number | null = null
      page.once('load', () => (firstPaintAt = Date.now()))

      await use()

      const video = page.video()
      if (!RECORDING || !video || !testInfo.tags.includes('@clip')) return
      const slug = path.basename(testInfo.file, '.spec.ts')
      const outDir = path.join(testInfo.project.outputDir, 'clips')
      await mkdir(outDir, { recursive: true })
      await page.close()
      await video.saveAs(path.join(outDir, `${slug}.webm`))
      const trimStart = firstPaintAt ? Math.max(0, (firstPaintAt - startedAt) / 1000 + 0.35) : 0.5
      await writeFile(path.join(outDir, `${slug}.json`), JSON.stringify({ slug, trimStart }, null, 2))
    },
    { auto: true },
  ],
})

/** Wait until the app has started MSW and exposed `window.msw` (see src/mocks/bridge.ts). */
export async function waitForMockWorker(page: Page): Promise<void> {
  await page.waitForFunction(() => window.msw !== undefined)
}

export async function fillShippingAndPayment(page: Page, cardNumber: string): Promise<void> {
  await page.getByLabel('Street address').fill('Sveavägen 44')
  await page.getByLabel('City').fill('Stockholm')
  await page.getByLabel('Postal code').fill('111 34')
  await page.getByLabel('Card number').pressSequentially(cardNumber, { delay: RECORDING ? 25 : 0 })
}
