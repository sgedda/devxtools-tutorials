import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { mockingEnabled } from './config'
import './styles.css'

async function enableMocking() {
  // Checked inline (not via mockingEnabled) so production builds drop MSW entirely.
  if (!import.meta.env.DEV || import.meta.env.VITE_ENABLE_MSW === 'false') return

  const { worker } = await import('./mocks/browser')
  await worker.start({
    // Assets and Vite's own requests pass straight through; warn about API calls we forgot to mock.
    onUnhandledFrame({ frame, defaults }) {
      if (frame.protocol !== 'http') return
      const { request } = frame.data as { request: Request }
      if (new URL(request.url).pathname.startsWith('/api/')) defaults.warn()
    },
  })

  const { exposeMswBridge } = await import('./mocks/bridge')
  exposeMswBridge(worker)
}

enableMocking().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App mocked={mockingEnabled} />
    </StrictMode>,
  )
})
