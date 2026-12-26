import { JWT_KEY, REFRESH_KEY } from './types'

export type HttpResult<T> = { status: number; body: T | null }

export interface PostOptions {
  /** abort after this long and answer { status: 408 } */
  timeoutMs?: number
  /** send without the token and never refresh (login, noauth calls) */
  noAuth?: boolean
  /** on a 401 just return it instead of refreshing (logout) */
  noRefresh?: boolean
}

export class HttpError extends Error {
  status: number
  body: unknown
  constructor(status: number, body: unknown) {
    super(`HTTP ${status}`)
    this.status = status
    this.body = body
  }
}

/** The session may still be fine, but ThingsBoard could not be asked (network down, server restarting). */
export class TransientAuthError extends Error {
  constructor() {
    super('could not renew the session now')
  }
}

/** Thrown when the session is gone and the user has to log in again. */
export class AuthLostError extends Error {
  constructor() {
    super('auth lost')
  }
}

export interface Http {
  /** rejects (network failure) when nothing answers within timeoutMs, 20 s by default; a 200 that is not JSON is an HttpError */
  get<T>(path: string, query?: Record<string, string | number>, timeoutMs?: number): Promise<T>
  /** never throws for HTTP errors: status 0 is a network failure, 408 an app-side timeout */
  post<T>(path: string, body?: unknown, opts?: PostOptions): Promise<HttpResult<T>>
  /** same contract as post, with PUT */
  put<T>(path: string, body?: unknown, opts?: PostOptions): Promise<HttpResult<T>>
  /** same contract as post, with DELETE */
  del<T>(path: string, opts?: PostOptions): Promise<HttpResult<T>>
  /** the current JWT, refreshed first when it expires within 60 s; null when signed out */
  token(): Promise<string | null>
  setTokens(jwt: string, refresh: string): void
  clearTokens(): void
  resetSession(): void
  subscribeAuthLost(cb: () => void): () => void
}

const GET_TIMEOUT_MS = 20_000
const REFRESH_TIMEOUT_MS = 15_000

function withQuery(path: string, query?: Record<string, string | number>): string {
  if (!query) return path
  const qs = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)])).toString()
  return qs ? `${path}?${qs}` : path
}

/** exp of a JWT in ms, or null when the token cannot be read */
function jwtExpiry(jwt: string): number | null {
  try {
    const part = jwt.split('.')[1]
    if (!part) return null
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')))
    return typeof json.exp === 'number' ? json.exp * 1000 : null
  } catch {
    return null
  }
}

async function readBody(res: Response): Promise<unknown> {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export function createHttp(opts: { fetch: typeof fetch; storage: Storage; onAuthLost: () => void }): Http {
  const { storage } = opts
  const lostListeners = new Set<() => void>()
  let lostReported = false
  let sessionEpoch = 0

  type Renewal = 'ok' | 'lost' | 'transient' | 'stale'
  let refreshing: { epoch: number; promise: Promise<Renewal> } | null = null

  const clearTokens = () => {
    sessionEpoch += 1
    refreshing = null
    storage.removeItem(JWT_KEY)
    storage.removeItem(REFRESH_KEY)
  }

  const authLost = (epoch: number) => {
    if (epoch !== sessionEpoch) return
    clearTokens()
    if (lostReported) return
    lostReported = true
    opts.onAuthLost()
    lostListeners.forEach((cb) => cb())
  }

  /** Only a 400/401 from /api/auth/token means the session is gone; a network failure or 5xx is worth retrying later. */
  const refresh = (): Promise<Renewal> => {
    const epoch = sessionEpoch
    if (refreshing && refreshing.epoch === epoch) return refreshing.promise
    const refreshToken = storage.getItem(REFRESH_KEY)
    if (!refreshToken) return Promise.resolve('lost')
    const entry: { epoch: number; promise: Promise<Renewal> } = { epoch, promise: Promise.resolve('stale') }
    entry.promise = (async (): Promise<Renewal> => {
      // a refresh nobody answers must not leave every later call waiting on it
      const ctl = new AbortController()
      const timer = setTimeout(() => ctl.abort(), REFRESH_TIMEOUT_MS)
      try {
        const res = await opts.fetch('/api/auth/token', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
          signal: ctl.signal,
        })
        if (epoch !== sessionEpoch) return 'stale'
        if (res.status === 400 || res.status === 401) return 'lost'
        if (!res.ok) return 'transient'
        const body = (await readBody(res)) as { token?: string; refreshToken?: string } | null
        if (epoch !== sessionEpoch) return 'stale'
        if (!body?.token || !body.refreshToken) return 'transient'
        storage.setItem(JWT_KEY, body.token)
        storage.setItem(REFRESH_KEY, body.refreshToken)
        return 'ok'
      } catch {
        return epoch !== sessionEpoch ? 'stale' : 'transient'
      } finally {
        clearTimeout(timer)
        if (refreshing === entry) refreshing = null
      }
    })()
    refreshing = entry
    return entry.promise
  }

  /** one request; the token header is read before any await */
  const send = (method: string, url: string, body: unknown, o: PostOptions) => {
    const headers: Record<string, string> = { accept: 'application/json' }
    if (body !== undefined) headers['content-type'] = 'application/json'
    const jwt = storage.getItem(JWT_KEY)
    if (!o.noAuth && jwt) headers['x-authorization'] = `Bearer ${jwt}`
    const ctl = o.timeoutMs ? new AbortController() : null
    const timer = ctl ? setTimeout(() => ctl.abort(), o.timeoutMs) : null
    return opts
      .fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl?.signal })
      .finally(() => {
        if (timer) clearTimeout(timer)
      })
  }

  /** a request that refreshes once on 401; throws AuthLostError when the session is gone */
  const call = async (method: string, url: string, body: unknown, o: PostOptions): Promise<Response> => {
    const epoch = sessionEpoch
    const res = await send(method, url, body, o)
    if (res.status !== 401 || o.noAuth || o.noRefresh) return res
    if (epoch !== sessionEpoch) throw new AuthLostError()
    const renewal = await refresh()
    if (renewal === 'stale' || epoch !== sessionEpoch) throw new AuthLostError()
    if (renewal === 'transient') throw new TransientAuthError()
    if (renewal === 'ok') {
      const again = await send(method, url, body, o)
      if (again.status !== 401) return again
      if (epoch !== sessionEpoch) throw new AuthLostError()
    }
    authLost(epoch)
    throw new AuthLostError()
  }

  const write = async <T>(method: string, path: string, body: unknown, o: PostOptions): Promise<HttpResult<T>> => {
    try {
      const res = await call(method, path, body, o)
      return { status: res.status, body: (await readBody(res)) as T | null }
    } catch (e) {
      if (e instanceof AuthLostError) throw e
      if (e instanceof DOMException && e.name === 'AbortError') return { status: 408, body: null }
      return { status: 0, body: null }
    }
  }

  return {
    async get<T>(path: string, query?: Record<string, string | number>, timeoutMs = GET_TIMEOUT_MS): Promise<T> {
      const res = await call('GET', withQuery(path, query), undefined, { timeoutMs })
      const body = await readBody(res)
      if (!res.ok) throw new HttpError(res.status, body)
      // a proxy or SPA fallback answering 200 with a web page is not data
      if (typeof body === 'string') throw new HttpError(res.status, body)
      return body as T
    },

    post: <T>(path: string, body?: unknown, o: PostOptions = {}) => write<T>('POST', path, body, o),

    put: <T>(path: string, body?: unknown, o: PostOptions = {}) => write<T>('PUT', path, body, o),

    del: <T>(path: string, o: PostOptions = {}) => write<T>('DELETE', path, undefined, o),

    async token() {
      const jwt = storage.getItem(JWT_KEY)
      if (!jwt) return null
      const epoch = sessionEpoch
      const exp = jwtExpiry(jwt)
      if (exp !== null && exp - Date.now() < 60_000) {
        const renewal = await refresh()
        if (renewal === 'stale' || epoch !== sessionEpoch) return null
        if (renewal === 'lost') {
          authLost(epoch)
          return null
        }
        // offline: keep the session and hand back what we have; the caller tries again later
        return storage.getItem(JWT_KEY)
      }
      return jwt
    },

    setTokens(jwt: string, refreshToken: string) {
      sessionEpoch += 1
      refreshing = null
      storage.setItem(JWT_KEY, jwt)
      storage.setItem(REFRESH_KEY, refreshToken)
      lostReported = false
    },

    clearTokens,

    resetSession() {
      sessionEpoch += 1
      refreshing = null
      lostReported = false
    },

    subscribeAuthLost(cb: () => void) {
      lostListeners.add(cb)
      return () => {
        lostListeners.delete(cb)
      }
    },
  }
}
