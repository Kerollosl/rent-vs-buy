import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/schibsted-grotesk/wght.css'
import App from './App'
import type { HouseholdBudget } from './lib/planning'
import './styles.css'

interface Kept { budget?: HouseholdBudget }

declare global {
  interface Window {
    /** Present when the page runs as a Claude artifact; carries typed values over a new version. */
    claude?: { hot?: { data?: Kept; ready?: (start: (kept?: Kept) => void) => void; snapshot?: (read: () => Kept) => void } }
  }
}

const start = (kept?: Kept) => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App initialBudget={kept?.budget} />
    </React.StrictMode>,
  )
}

const hot = window.claude?.hot
if (hot?.ready) hot.ready(start)
else start(hot?.data)
