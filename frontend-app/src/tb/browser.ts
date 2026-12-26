import { createTbClient, type TbClient } from './client'

/** The real ThingsBoard client for the browser: same origin, so /api and /api/ws need no CORS. */
export function createBrowserTbClient(): TbClient {
  return createTbClient({
    fetch: window.fetch.bind(window),
    storage: window.localStorage,
    impersonationStorage: window.sessionStorage,
    socket: (url) => new WebSocket(url),
    origin: window.location.origin,
  })
}
