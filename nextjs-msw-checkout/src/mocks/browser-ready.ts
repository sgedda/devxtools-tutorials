'use client'

import { browserMswEnabled } from '@/lib/config'

let ready: Promise<void> | undefined

/**
 * Starts MSW's service worker once, in the browser, when mocking is enabled.
 * Client components await this before their first fetch so it can't race the worker.
 */
export function mswReady(): Promise<void> {
  if (!browserMswEnabled || typeof window === 'undefined') return Promise.resolve()
  ready ??= import('./browser').then(async ({ worker }) => {
    await worker.start({ quiet: true, onUnhandledFrame: 'bypass' })
  })
  return ready
}
