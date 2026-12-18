import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/golos-text'
import './styles.css'
import App from './App.tsx'

/**
 * Starts the mock server before the first render, so no request can slip out
 * unanswered. The deployed demo has no backend, so mocks are on by default;
 * with VITE_API_MOCKS=off this step is skipped and the mock code is never
 * downloaded.
 */
async function prepareDevTools(): Promise<ReactNode> {
  if (import.meta.env.VITE_API_MOCKS === 'off') return null
  const { startMockServer } = await import('./mocks/browser')
  return startMockServer()
}

void prepareDevTools().then((devTools) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App devTools={devTools} />
    </StrictMode>,
  )
})
