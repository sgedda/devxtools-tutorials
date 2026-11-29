import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'
import { T } from '../src/testIDs'

export { expect, T }
export const RECORDING = Boolean(process.env.RECORD_CLIPS)

export const USER = { email: 'maya@northwind.example', password: 'northwind' }

export const test = base.extend<{ pace: (ms?: number) => Promise<void>; clipStart: () => void; clip: void }>({
  /** Pause for readable recordings; a no-op unless RECORD_CLIPS is set. */
  pace: async ({ page }, use) => {
    await use(async (ms = 700) => {
      if (RECORDING) await page.waitForTimeout(ms)
    })
  },
  /** Marks where the clip should begin (setup before this is trimmed away). */
  clipStart: async ({}, use, testInfo) => {
    await use(() => testInfo.annotations.push({ type: 'clipStart', description: String(Date.now()) }))
  },
  /**
   * Saves the video of `@clip` tests to test-results/clips/<slug>.webm while recording.
   * The slug comes from a `{ type: 'slug' }` annotation, else <spec>-<project>.
   */
  clip: [
    async ({ page }, use, testInfo) => {
      const startedAt = Date.now()
      let firstPaintAt: number | null = null
      page.once('load', () => (firstPaintAt = Date.now()))
      await use()
      const video = page.video()
      if (!RECORDING || !video || !testInfo.tags.includes('@clip')) return
      const slug =
        testInfo.annotations.find((a) => a.type === 'slug')?.description ??
        `${path.basename(testInfo.file, '.spec.ts')}-${testInfo.project.name}`
      const outDir = path.join(testInfo.project.outputDir, 'clips')
      await mkdir(outDir, { recursive: true })
      await page.close()
      await video.saveAs(path.join(outDir, `${slug}.webm`))
      const mark = testInfo.annotations.find((a) => a.type === 'clipStart')?.description
      const trimStart = mark
        ? (Number(mark) - startedAt) / 1000
        : firstPaintAt
          ? (firstPaintAt - startedAt) / 1000 + 0.4
          : 0.5
      await writeFile(path.join(outDir, `${slug}.json`), JSON.stringify({ slug, trimStart }))
    },
    { auto: true },
  ],
})

export async function signIn(page: Page, scenario?: string) {
  await page.goto(scenario ? `/?mockScenario=${scenario}` : '/')
  await expect(page.getByTestId(T.loginScreen)).toBeVisible()
  await page.getByTestId(T.emailInput).pressSequentially(USER.email, { delay: RECORDING ? 30 : 0 })
  await page.getByTestId(T.passwordInput).fill(USER.password)
  await page.getByTestId(T.signInButton).click()
  await expect(page.getByTestId(T.catalogScreen)).toBeVisible()
}
