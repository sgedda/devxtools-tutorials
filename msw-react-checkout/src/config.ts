/** MSW runs only on the dev server, and can be switched off with VITE_ENABLE_MSW=false. */
export const mockingEnabled = import.meta.env.DEV && import.meta.env.VITE_ENABLE_MSW !== 'false'
