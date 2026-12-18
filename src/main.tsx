import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

/**
 * Starts the mock server before the first render, so no request can slip out
 * unanswered. The deployed demo has no backend, so mocks are on by default;
 * VITE_API_MOCKS=off skips this step and the mock code is never downloaded.
 */
async function enableMocking(): Promise<void> {
  if (import.meta.env.VITE_API_MOCKS === 'off') return
  const { worker } = await import('./mocks/browser')
  await worker.start({ onUnhandledFrame: 'bypass' })
}

void enableMocking().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
