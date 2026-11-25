import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App'
import { createBrowserTbClient } from './tb/browser'

const tb = createBrowserTbClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App tb={tb} />
    </BrowserRouter>
  </StrictMode>,
)
