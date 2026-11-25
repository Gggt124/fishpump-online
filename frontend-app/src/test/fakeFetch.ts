// A fake fetch for src/tb tests. Routes are "METHOD /path" (query string ignored).
// Each route holds a queue of responses; the last one repeats.

export interface FakeResponse {
  status?: number
  body?: unknown
  /** reject the fetch instead of answering (network failure) */
  networkError?: boolean
  /** never answer until the request is aborted */
  hang?: boolean
}

export interface FakeCall {
  method: string
  url: string
  path: string
  headers: Record<string, string>
  body: unknown
}

export function createFakeFetch(routes: Record<string, FakeResponse | FakeResponse[]> = {}) {
  const queues = new Map<string, FakeResponse[]>()
  for (const [k, v] of Object.entries(routes)) queues.set(k, Array.isArray(v) ? [...v] : [v])
  const calls: FakeCall[] = []

  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = new URL(url, 'http://app.test').pathname
    const headers: Record<string, string> = {}
    new Headers(init?.headers).forEach((v, k) => (headers[k.toLowerCase()] = v))
    let body: unknown = undefined
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body)
      } catch {
        body = init.body
      }
    }
    calls.push({ method, url, path, headers, body })
    const key = `${method} ${path}`
    const q = queues.get(key)
    if (!q || q.length === 0) return new Response(JSON.stringify({ message: `no route ${key}` }), { status: 404 })
    const r = q.length > 1 ? q.shift()! : q[0]
    if (r.networkError) throw new TypeError('Failed to fetch')
    if (r.hang) {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      })
    }
    const status = r.status ?? 200
    const text = r.body === undefined ? '' : JSON.stringify(r.body)
    return new Response(status === 204 ? null : text, {
      status,
      headers: { 'content-type': 'application/json' },
    })
  }) as typeof globalThis.fetch

  return {
    fetch,
    calls,
    /** how many calls reached this path (any method) */
    count: (path: string) => calls.filter((c) => c.path === path).length,
    /** replace or add a route */
    route(key: string, r: FakeResponse | FakeResponse[]) {
      queues.set(key, Array.isArray(r) ? [...r] : [r])
    },
  }
}
