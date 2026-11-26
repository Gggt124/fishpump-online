import { createFakeFetch } from '@/test/fakeFetch'
import { createAuth, LoginError } from './auth'
import { createHttp, HttpError } from './http'

function setup(routes: Parameters<typeof createFakeFetch>[0] = {}) {
  const ff = createFakeFetch(routes)
  const http = createHttp({ fetch: ff.fetch, storage: localStorage, onAuthLost: vi.fn() })
  return { ff, http, auth: createAuth(http, localStorage) }
}

afterEach(() => vi.useRealTimers())

test('a GET that never answers rejects after 20 s', async () => {
  vi.useFakeTimers()
  const { http } = setup({ 'GET /api/x': { hang: true } })
  const p = http.get('/api/x').then(() => 'ok', (e) => e)
  await vi.advanceTimersByTimeAsync(19_000)
  let settled = false
  void p.then(() => (settled = true))
  await vi.advanceTimersByTimeAsync(0)
  expect(settled).toBe(false)
  await vi.advanceTimersByTimeAsync(2000)
  expect(((await p) as Error).name).toBe('AbortError')
})

test('login whose /api/auth/user hangs ends as a network error', async () => {
  vi.useFakeTimers()
  const { auth } = setup({
    'POST /api/auth/login': { body: { token: 'J1', refreshToken: 'R1' } },
    'GET /api/auth/user': { hang: true },
  })
  const p = auth.login('a@b.co', 'pw').then(() => null, (e) => e)
  await vi.advanceTimersByTimeAsync(21_000)
  const err = await p
  expect(err).toBeInstanceOf(LoginError)
  expect((err as LoginError).kind).toBe('network')
})

test('start-up currentUser rejects (not signed out) when /api/auth/user hangs', async () => {
  vi.useFakeTimers()
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const { auth } = setup({ 'GET /api/auth/user': { hang: true } })
  const p = auth.currentUser().then(() => 'resolved', () => 'rejected')
  await vi.advanceTimersByTimeAsync(21_000)
  expect(await p).toBe('rejected')
})

test('a hung token refresh gives up as transient and later 401s start a new refresh', async () => {
  vi.useFakeTimers()
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const { http, ff } = setup({
    'GET /api/y': { status: 401 },
    'POST /api/auth/token': { hang: true },
  })
  const p1 = http.get('/api/y').then(() => 'ok', (e) => e)
  await vi.advanceTimersByTimeAsync(21_000)
  expect((await p1).constructor.name).toBe('TransientAuthError')
  const p2 = http.get('/api/y').then(() => 'ok', (e) => e)
  await vi.advanceTimersByTimeAsync(0)
  expect(ff.count('/api/auth/token')).toBe(2)
  await vi.advanceTimersByTimeAsync(21_000)
  await p2
  expect(localStorage.getItem('fp.refresh')).toBe('R1')
})

test('a 200 that is not JSON is an error on GET, not data', async () => {
  const ff = createFakeFetch()
  const html = (async () => new Response('<!doctype html><html></html>', { status: 200, headers: { 'content-type': 'text/html' } })) as unknown as typeof fetch
  void ff
  const http = createHttp({ fetch: html, storage: localStorage, onAuthLost: vi.fn() })
  const err = await http.get('/api/tenant/devices').then(() => null, (e) => e)
  expect(err).toBeInstanceOf(HttpError)
  expect((err as HttpError).status).toBe(200)
})

test('an empty 200 body is still null on GET', async () => {
  const ok = (async () => new Response('', { status: 200 })) as unknown as typeof fetch
  const http = createHttp({ fetch: ok, storage: localStorage, onAuthLost: vi.fn() })
  expect(await http.get('/api/z')).toBeNull()
})
