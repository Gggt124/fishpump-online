import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './app/App'
import { createAppRouter } from './app/routes'
import { createBrowserTbClient } from './tb/browser'

const tb = createBrowserTbClient()
const router = createAppRouter({})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App tb={tb} router={router} />
  </StrictMode>,
)
