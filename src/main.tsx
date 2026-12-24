import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { captureSplashScene } from './splash/scene'

// The mock backend persists everything, so there needs to be a way back to a
// blank slate. Development only — `import.meta.env.DEV` is false in a build, so
// this whole block is stripped out.
if (import.meta.env.DEV) {
  Object.defineProperty(window, 'haunt', {
    value: {
      /** Wipes the prototype's data and reloads from the fixtures. */
      async reset() {
        const { resetMockDataSource } = await import('./data/mockDataSource')
        resetMockDataSource()
        window.location.reload()
      },
    },
    configurable: true,
  })
}

/*
 * Ask the browser to keep our storage, and don't wait for the answer.
 *
 * The active session lives in localStorage — Supabase's refresh token — so an
 * eviction means signing in again. Username/password credentials make that
 * possible without relying on this browser's stored session.
 * Chromium grants this silently once a site has any engagement; Safari ties it to
 * the app being on the Home Screen, which is also where its seven-day cap on
 * script-writable storage stops applying.
 */
void navigator.storage?.persist?.()?.catch(() => undefined)

// Before React mounts over it: BootScreen redraws the splash from this copy.
captureSplashScene()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
