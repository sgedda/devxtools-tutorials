import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The "real" orders API would run on :4010. It is deliberately NOT part of this
// sample: with MSW disabled (Step 1) every /api request is proxied there and
// fails, which is exactly the unmocked baseline we want to see.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4010',
        changeOrigin: true,
      },
    },
  },
})
