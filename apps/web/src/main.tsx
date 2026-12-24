import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { loadCircuits } from './domain/presets'
import { I18nProvider } from './i18n/I18nProvider'
import { namesUnfetchedCircuit } from './services/lapLink'
import './styles.css'

const start = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <I18nProvider>
        <App />
      </I18nProvider>
    </StrictMode>,
  )

// Whoever opens a link to a circuit sees that circuit first, and not the
// example for a moment. If its shape cannot be fetched, the app says so.
if (namesUnfetchedCircuit(window.location.hash)) loadCircuits().then(start, start)
else start()
