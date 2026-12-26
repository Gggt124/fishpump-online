import { createFakeFetch } from '@/test/fakeFetch'
import { createAuth, LoginError, toUser } from './auth'
import { AuthLostError, createHttp } from './http'

const NULL_ID = '13814000-1dd2-11b2-8080-808080808080'
const customerUser = {
  id: { id: 'u1' },
  email: 'a@b.co',
  authority: 'CUSTOMER_USER',
  customerId: { id: 'c1' },
  firstName: 'สมชาย',
  additionalInfo: {},
}

function setup(routes: Parameters<typeof createFakeFetch>[0] = {}) {
  const ff = createFakeFetch(routes)
  const onAuthLost = vi.fn()
  const http = createHttp({ fetch: ff.fetch, storage: localStorage, onAuthLost })
  const auth = createAuth(http, localStorage)
  return { ff, http, auth, onAuthLost }
}

test('login stores both tokens and loads the user', async () => {
  const { auth } = setup({
    'POST /api/auth/login': { body: { token: 'J1', refreshToken: 'R1' } },
    'GET /api/auth/user': { body: customerUser },
  })
  const user = await auth.login('a@b.co', 'pw')
  expect(localStorage.getItem('fp.jwt')).toBe('J1')
  expect(localStorage.getItem('fp.refresh')).toBe('R1')
  expect(user).toMatchObject({ id: 'u1', authority: 'CUSTOMER_USER', customerId: 'c1', fishpumpRole: null })
})

test('login sends the token on later calls', async () => {
  const { auth, ff } = setup({
    'POST /api/auth/login': { body: { token: 'J1', refreshToken: 'R1' } },
    'GET /api/auth/user': { body: customerUser },
  })
  await auth.login('a@b.co', 'pw')
  const userCall = ff.calls.find((c) => c.path === '/api/auth/user')!
  expect(userCall.headers['x-authorization']).toBe('Bearer J1')
})

test('a tenant admin has no customer and reads fishpump_role', async () => {
  const { auth } = setup({
    'POST /api/auth/login': { body: { token: 'J1', refreshToken: 'R1' } },
    'GET /api/auth/user': {
      body: { ...customerUser, authority: 'TENANT_ADMIN', customerId: { id: NULL_ID }, additionalInfo: { fishpump_role: 'technician' } },
    },
  })
  const user = await auth.login('a@b.co', 'pw')
  expect(user).toMatchObject({ authority: 'TENANT_ADMIN', customerId: null, fishpumpRole: 'technician' })
})

test('toUser reads the tenant id, and an empty string when it is missing', () => {
  expect(toUser({ ...customerUser, tenantId: { id: 't1' } } as never).tenantId).toBe('t1')
  expect(toUser(customerUser as never).tenantId).toBe('')
})

test('401 on login is bad_credentials and keeps no token', async () => {
  const { auth, onAuthLost } = setup({
    'POST /api/auth/login': { status: 401, body: { message: 'Invalid username or password', errorCode: 10 } },
  })
  const err = await auth.login('a@b.co', 'bad').catch((e) => e)
  expect(err).toBeInstanceOf(LoginError)
  expect(err.kind).toBe('bad_credentials')
  expect(localStorage.getItem('fp.jwt')).toBeNull()
  expect(onAuthLost).not.toHaveBeenCalled()
})

test('a locked account is locked', async () => {
  const { auth } = setup({
    'POST /api/auth/login': { status: 401, body: { message: 'User account is locked due to security policy', errorCode: 10 } },
  })
  const err = await auth.login('a@b.co', 'bad').catch((e) => e)
  expect(err.kind).toBe('locked')
})

test('network failure on login is network', async () => {
  const { auth } = setup({ 'POST /api/auth/login': { networkError: true } })
  const err = await auth.login('a@b.co', 'pw').catch((e) => e)
  expect(err.kind).toBe('network')
})

test('a server error on login is server', async () => {
  const { auth } = setup({ 'POST /api/auth/login': { status: 500, body: {} } })
  const err = await auth.login('a@b.co', 'pw').catch((e) => e)
  expect(err.kind).toBe('server')
})

test('a 401 on a call refreshes once and retries', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const { http, ff } = setup({
    'GET /api/x': [{ status: 401, body: {} }, { body: { v: 1 } }],
    'POST /api/auth/token': { body: { token: 'J2', refreshToken: 'R2' } },
  })
  expect(await http.get('/api/x')).toEqual({ v: 1 })
  expect(ff.count('/api/auth/token')).toBe(1)
  expect(ff.calls.find((c) => c.path === '/api/auth/token')!.body).toEqual({ refreshToken: 'R1' })
  expect(localStorage.getItem('fp.jwt')).toBe('J2')
  expect(localStorage.getItem('fp.refresh')).toBe('R2')
  expect(ff.calls.at(-1)!.headers['x-authorization']).toBe('Bearer J2')
})

test('refresh fails once then logs out', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const { http, ff, onAuthLost } = setup({
    'GET /api/x': { status: 401, body: {} },
    'POST /api/auth/token': { status: 401, body: {} },
  })
  await expect(http.get('/api/x')).rejects.toThrow()
  expect(ff.count('/api/auth/token')).toBe(1)
  expect(localStorage.getItem('fp.jwt')).toBeNull()
  expect(localStorage.getItem('fp.refresh')).toBeNull()
  expect(onAuthLost).toHaveBeenCalledTimes(1)
})

test('a call with no refresh token logs out without asking for one', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  const { http, ff, onAuthLost } = setup({ 'GET /api/x': { status: 401, body: {} } })
  await expect(http.get('/api/x')).rejects.toThrow()
  expect(ff.count('/api/auth/token')).toBe(0)
  expect(onAuthLost).toHaveBeenCalledTimes(1)
})

test('two calls that both get 401 share one refresh', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const { http, ff } = setup({
    'GET /api/a': [{ status: 401, body: {} }, { body: { a: 1 } }],
    'GET /api/b': [{ status: 401, body: {} }, { body: { b: 1 } }],
    'POST /api/auth/token': { body: { token: 'J2', refreshToken: 'R2' } },
  })
  const [a, b] = await Promise.all([http.get('/api/a'), http.get('/api/b')])
  expect(a).toEqual({ a: 1 })
  expect(b).toEqual({ b: 1 })
  expect(ff.count('/api/auth/token')).toBe(1)
})

test('get passes the query string', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  const { http, ff } = setup({ 'GET /api/x': { body: [] } })
  await http.get('/api/x', { pageSize: 100, type: 'fishpump' })
  expect(ff.calls[0].url).toBe('/api/x?pageSize=100&type=fishpump')
})

test('post returns the status and body without throwing', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  const { http } = setup({ 'POST /api/rpc': { status: 409, body: { message: 'offline' } } })
  expect(await http.post('/api/rpc', { a: 1 })).toEqual({ status: 409, body: { message: 'offline' } })
})

test('post that passes timeoutMs answers 408 when nothing comes back', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  const { http } = setup({ 'POST /api/rpc': { hang: true } })
  expect(await http.post('/api/rpc', {}, { timeoutMs: 20 })).toEqual({ status: 408, body: null })
})

test('logout clears both tokens', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const { auth } = setup({ 'POST /api/auth/logout': { status: 200 } })
  auth.logout()
  expect(localStorage.getItem('fp.jwt')).toBeNull()
  expect(localStorage.getItem('fp.refresh')).toBeNull()
})

test('logout tells the listeners', () => {
  const { auth } = setup({ 'POST /api/auth/logout': { status: 200 } })
  const cb = vi.fn()
  auth.onLogout(cb)
  auth.logout()
  expect(cb).toHaveBeenCalledTimes(1)
})

test('currentUser is null with no token and asks nothing', async () => {
  const { auth, ff } = setup()
  expect(await auth.currentUser()).toBeNull()
  expect(ff.calls).toHaveLength(0)
})

test('currentUser loads the user when a token is stored', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const { auth } = setup({ 'GET /api/auth/user': { body: customerUser } })
  expect(await auth.currentUser()).toMatchObject({ id: 'u1' })
})

test('activate and resetPassword log the user in', async () => {
  const { auth, ff } = setup({
    'POST /api/noauth/activate': { body: { token: 'J1', refreshToken: 'R1' } },
    'POST /api/noauth/resetPassword': { body: { token: 'J3', refreshToken: 'R3' } },
    'GET /api/auth/user': { body: customerUser },
  })
  expect(await auth.activate('AT', 'newpass1')).toMatchObject({ id: 'u1' })
  const act = ff.calls.find((c) => c.path === '/api/noauth/activate')!
  expect(act.url).toContain('sendActivationMail=false')
  expect(act.body).toEqual({ activateToken: 'AT', password: 'newpass1' })
  expect(localStorage.getItem('fp.jwt')).toBe('J1')

  expect(await auth.resetPassword('RT', 'newpass2')).toMatchObject({ id: 'u1' })
  expect(ff.calls.find((c) => c.path === '/api/noauth/resetPassword')!.body).toEqual({ resetToken: 'RT', password: 'newpass2' })
  expect(localStorage.getItem('fp.jwt')).toBe('J3')
})

test('requestReset posts the email and never reveals if it exists', async () => {
  const { auth, ff } = setup({ 'POST /api/noauth/resetPasswordByEmail': [{ status: 400, body: {} }, { status: 200 }] })
  await expect(auth.requestReset('nobody@x.co')).resolves.toBeUndefined()
  await expect(auth.requestReset('a@b.co')).resolves.toBeUndefined()
  expect(ff.calls[0].body).toEqual({ email: 'nobody@x.co' })
})

test('passwordPolicy reads the minimum length and falls back to 6', async () => {
  const { auth, ff } = setup({ 'GET /api/noauth/userPasswordPolicy': { body: { minimumLength: 8 } } })
  expect(await auth.passwordPolicy()).toEqual({ minimumLength: 8 })
  ff.route('GET /api/noauth/userPasswordPolicy', { status: 500, body: {} })
  expect(await auth.passwordPolicy()).toEqual({ minimumLength: 6 })
})

test.each([
  ['a network failure', { networkError: true }],
  ['a server error', { status: 502, body: {} }],
] as const)('%s during refresh keeps the session', async (_name, tokenAnswer) => {
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const { http, onAuthLost } = setup({ 'GET /api/x': { status: 401, body: {} }, 'POST /api/auth/token': tokenAnswer })
  const err = await http.get('/api/x').catch((e) => e)
  expect(err).toBeInstanceOf(Error)
  expect(err).not.toBeInstanceOf(AuthLostError)
  expect(localStorage.getItem('fp.jwt')).toBe('J1')
  expect(localStorage.getItem('fp.refresh')).toBe('R1')
  expect(onAuthLost).not.toHaveBeenCalled()
})

test('token() while offline near expiry keeps the session and hands back the old token', async () => {
  const exp = Math.floor(Date.now() / 1000) + 30
  const jwt = `h.${btoa(JSON.stringify({ exp }))}.s`
  localStorage.setItem('fp.jwt', jwt)
  localStorage.setItem('fp.refresh', 'R1')
  const { http, onAuthLost } = setup({ 'POST /api/auth/token': { networkError: true } })
  expect(await http.token()).toBe(jwt)
  expect(onAuthLost).not.toHaveBeenCalled()
  expect(localStorage.getItem('fp.refresh')).toBe('R1')
})

test('currentUser rethrows a network failure instead of reporting "signed out"', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const { auth } = setup({ 'GET /api/auth/user': { networkError: true } })
  await expect(auth.currentUser()).rejects.toThrow()
})

test('currentUser is null when the server says the session is gone', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const { auth } = setup({ 'GET /api/auth/user': { status: 401, body: {} }, 'POST /api/auth/token': { status: 401, body: {} } })
  expect(await auth.currentUser()).toBeNull()
})

test('changePassword stores the new token pair when ThingsBoard sends one', async () => {
  const { auth, ff } = setup({ 'POST /api/auth/changePassword': { body: { token: 'J2', refreshToken: 'R2' } } })
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  expect(await auth.changePassword('old-pw', 'new-pw')).toBe('ok')
  expect(ff.calls[0].body).toEqual({ currentPassword: 'old-pw', newPassword: 'new-pw' })
  expect(localStorage.getItem('fp.jwt')).toBe('J2')
  expect(localStorage.getItem('fp.refresh')).toBe('R2')
})

test('changePassword keeps the old tokens when ThingsBoard sends none', async () => {
  const { auth } = setup({ 'POST /api/auth/changePassword': { status: 200 } })
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  expect(await auth.changePassword('old-pw', 'new-pw')).toBe('ok')
  expect(localStorage.getItem('fp.jwt')).toBe('J1')
  expect(localStorage.getItem('fp.refresh')).toBe('R1')
})

test('changePassword with a wrong current password is wrong_current', async () => {
  const { auth } = setup({ 'POST /api/auth/changePassword': { status: 400, body: { message: "Current password doesn't match!" } } })
  expect(await auth.changePassword('bad', 'new-pw')).toBe('wrong_current')
})

test('changePassword other 400 is rejected and a dropped connection is network', async () => {
  const a = setup({ 'POST /api/auth/changePassword': { status: 400, body: { message: 'Password too short' } } })
  expect(await a.auth.changePassword('old-pw', 'x')).toBe('rejected')
  const b = setup({ 'POST /api/auth/changePassword': { networkError: true } })
  expect(await b.auth.changePassword('old-pw', 'new-pw')).toBe('network')
})

test('toUser reads phone attribute with tel prefix stripped and savePhone posts full user record', async () => {
  localStorage.setItem('fp.jwt', 'J1')
  const { auth, ff } = setup({
    'GET /api/auth/user': {
      body: { id: { id: 'u1' }, email: 'c@e.test', authority: 'CUSTOMER_USER', phone: 'tel:0812345678', customerId: { id: 'c1' }, tenantId: { id: 't1' } },
    },
    'POST /api/user': {
      body: { id: { id: 'u1' }, email: 'c@e.test', authority: 'CUSTOMER_USER', phone: 'tel:0899998888', customerId: { id: 'c1' }, tenantId: { id: 't1' } },
    },
  })
  const cur = await auth.currentUser()
  expect(cur?.phone).toBe('0812345678')
  const updated = await auth.savePhone('0899998888')
  expect(updated.phone).toBe('0899998888')
  expect(ff.calls[2].body).toMatchObject({ id: { id: 'u1' }, phone: 'tel:0899998888' })
})

test('login clears stored tokens when loading /api/auth/user fails', async () => {
  const { auth } = setup({
    'POST /api/auth/login': { body: { token: 'J1', refreshToken: 'R1' } },
    'GET /api/auth/user': { status: 500, body: {} },
  })
  const err = await auth.login('a@b.co', 'pw').catch((e) => e)
  expect(err).toBeInstanceOf(LoginError)
  expect(localStorage.getItem('fp.jwt')).toBeNull()
  expect(localStorage.getItem('fp.refresh')).toBeNull()
})

test('a stale refresh finishing after logout does not restore tokens', async () => {
  let resolveRefresh!: (r: Response) => void
  let markStarted!: () => void
  const refreshStarted = new Promise<void>((r) => {
    markStarted = r
  })
  const fetchFn = vi.fn((input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('/api/auth/token')) {
      markStarted()
      return new Promise<Response>((r) => {
        resolveRefresh = r
      })
    }
    return Promise.resolve(new Response('{}', { status: 401 }))
  }) as unknown as typeof fetch
  const http = createHttp({ fetch: fetchFn, storage: localStorage, onAuthLost: vi.fn() })
  const auth = createAuth(http, localStorage)
  http.setTokens('J1', 'R1')
  const req = http.get('/api/x').catch((e) => e)
  await refreshStarted
  auth.logout()
  resolveRefresh(new Response(JSON.stringify({ token: 'OLD_J', refreshToken: 'OLD_R' }), { status: 200 }))
  await req
  expect(localStorage.getItem('fp.jwt')).toBeNull()
  expect(localStorage.getItem('fp.refresh')).toBeNull()
})

test('a stale refresh finishing after switching accounts does not overwrite new tokens', async () => {
  let resolveRefresh!: (r: Response) => void
  let markStarted!: () => void
  const refreshStarted = new Promise<void>((r) => {
    markStarted = r
  })
  const fetchFn = vi.fn((input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('/api/auth/token')) {
      markStarted()
      return new Promise<Response>((r) => {
        resolveRefresh = r
      })
    }
    return Promise.resolve(new Response('{}', { status: 401 }))
  }) as unknown as typeof fetch
  const onAuthLost = vi.fn()
  const http = createHttp({ fetch: fetchFn, storage: localStorage, onAuthLost })
  http.setTokens('J1', 'R1')
  const req = http.get('/api/x').catch((e) => e)
  await refreshStarted
  http.setTokens('J2', 'R2')
  resolveRefresh(new Response(JSON.stringify({ token: 'STALE_J', refreshToken: 'STALE_R' }), { status: 200 }))
  await req
  expect(localStorage.getItem('fp.jwt')).toBe('J2')
  expect(localStorage.getItem('fp.refresh')).toBe('R2')
  expect(onAuthLost).not.toHaveBeenCalled()
})

test('a stale 401 failing refresh after switching accounts does not clear new tokens', async () => {
  let resolveRefresh!: (r: Response) => void
  let markStarted!: () => void
  const refreshStarted = new Promise<void>((r) => {
    markStarted = r
  })
  const fetchFn = vi.fn((input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('/api/auth/token')) {
      markStarted()
      return new Promise<Response>((r) => {
        resolveRefresh = r
      })
    }
    return Promise.resolve(new Response('{}', { status: 401 }))
  }) as unknown as typeof fetch
  const onAuthLost = vi.fn()
  const http = createHttp({ fetch: fetchFn, storage: localStorage, onAuthLost })
  http.setTokens('J1', 'R1')
  const req = http.get('/api/x').catch((e) => e)
  await refreshStarted
  http.setTokens('J2', 'R2')
  resolveRefresh(new Response('{}', { status: 401 }))
  await req
  expect(localStorage.getItem('fp.jwt')).toBe('J2')
  expect(localStorage.getItem('fp.refresh')).toBe('R2')
  expect(onAuthLost).not.toHaveBeenCalled()
})

test('resetSession cancels an in-flight refresh so stale tokens are not saved', async () => {
  let resolveRefresh!: (r: Response) => void
  let markStarted!: () => void
  const refreshStarted = new Promise<void>((r) => {
    markStarted = r
  })
  const fetchFn = vi.fn((input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('/api/auth/token')) {
      markStarted()
      return new Promise<Response>((r) => {
        resolveRefresh = r
      })
    }
    return Promise.resolve(new Response('{}', { status: 401 }))
  }) as unknown as typeof fetch
  const http = createHttp({ fetch: fetchFn, storage: localStorage, onAuthLost: vi.fn() })
  localStorage.setItem('fp.jwt', 'old-cust-jwt')
  localStorage.setItem('fp.refresh', 'old-cust-ref')
  const req = http.get('/api/auth/user').catch((e) => e)
  await refreshStarted
  localStorage.setItem('fp.jwt', 'owner-jwt')
  localStorage.setItem('fp.refresh', 'owner-ref')
  http.resetSession()
  resolveRefresh(new Response(JSON.stringify({ token: 'new-cust-jwt', refreshToken: 'new-cust-ref' }), { status: 200 }))
  await req
  expect(localStorage.getItem('fp.jwt')).toBe('owner-jwt')
  expect(localStorage.getItem('fp.refresh')).toBe('owner-ref')
})

test('onLogout passes logout and auth_lost reasons', async () => {
  const manual = setup({ 'POST /api/auth/logout': { status: 200 } })
  const reasons: Array<string | undefined> = []
  manual.auth.onLogout((reason) => reasons.push(reason))
  manual.auth.logout()
  expect(reasons).toEqual(['logout'])

  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const lost = setup({
    'GET /api/x': { status: 401, body: {} },
    'POST /api/auth/token': { status: 401, body: {} },
  })
  const lostReasons: Array<string | undefined> = []
  lost.auth.onLogout((reason) => lostReasons.push(reason))
  await expect(lost.http.get('/api/x')).rejects.toThrow()
  expect(lostReasons).toEqual(['auth_lost'])
})
