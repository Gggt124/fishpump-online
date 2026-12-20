import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './app/App'
import { preloadRouteForPath, shouldPreloadRoutes } from './app/routePreload'
import { createAppRouter } from './app/routes'
import { createBrowserNotifyClient } from './notify/client'
import { createBrowserTbClient } from './tb/browser'

if (shouldPreloadRoutes()) {
  const path = window.location.pathname
  if (path.startsWith('/shop')) {
    preloadRouteForPath('/shop')
  } else if (
    path.startsWith('/pond/') ||
    path.startsWith('/graph') ||
    path.startsWith('/alerts') ||
    path.startsWith('/settings')
  ) {
    preloadRouteForPath('/graph')
    preloadRouteForPath('/alerts')
    preloadRouteForPath('/settings')
  }
}

const tb = createBrowserTbClient()
const notify = createBrowserNotifyClient(tb)
const router = createAppRouter({})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App tb={tb} notify={notify} router={router} />
  </StrictMode>,
)
