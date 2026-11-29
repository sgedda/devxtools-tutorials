'use client'

import { useEffect } from 'react'
import { mswReady } from '@/mocks/browser-ready'

/** Starts MSW in the browser as early as possible (only when mocking is enabled). */
export function MswBoot() {
  useEffect(() => {
    void mswReady()
  }, [])
  return null
}
