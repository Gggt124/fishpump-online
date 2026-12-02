import policy from '../../../thingsboard/rpc_policy.json'
import { createFakeFetch } from '@/test/fakeFetch'
import { AuthLostError, createHttp } from './http'
import { createShopPath } from './shopPath'

const SHOP = policy.shop
const PUMP = { enabled: true, prime_sec: 20, dry_trip_sec: 10, retry_wait_min: 5, retry_backoff: 2, max_retries: 3 }
const ASSET_ATTRS = '/api/plugins/telemetry/ASSET/as1/attributes/SERVER_SCOPE'
const ASSET_VALUES = '/api/plugins/telemetry/ASSET/as1/values/attributes/SERVER_SCOPE'
const ASSET_NAME = `${SHOP.asset_name_prefix}fishpump-aa`

const row = (value: unknown) => [{ key: SHOP.result_key, value, lastUpdateTs: 1 }]

function setup(routes: Parameters<typeof createFakeFetch>[0]) {
  localStorage.setItem('fp.jwt', 'J1')
  const ff = createFakeFetch({
    'GET /api/device/d1': { body: { id: { id: 'd1' }, name: 'fishpump-aa' } },
    'GET /api/tenant/assets': { body: { id: { id: 'as1', entityType: 'ASSET' }, name: ASSET_NAME } },
    [`POST ${ASSET_ATTRS}`]: { body: null },
    ...routes,
  })
  const http = createHttp({ fetch: ff.fetch, storage: localStorage, onAuthLost: () => {} })
  const shop = createShopPath(http)
  const posts = (path: string) => ff.calls.filter((c) => c.method === 'POST' && c.path === path)
  return { ff, shop, posts }
}

beforeEach(() => {
  vi.spyOn(crypto, 'randomUUID').mockReturnValue('11111111-1111-4111-8111-111111111111')
})
afterEach(() => vi.restoreAllMocks())

const RID = '11111111-1111-4111-8111-111111111111'

test('applyViaShop writes one apply_request on the shop asset and returns the matching result', async () => {
  const done = { request_id: RID, method: 'protection.set', ok: true, reply: { ok: true, pump: PUMP }, error: null }
  const { ff, shop, posts } = setup({
    [`GET ${ASSET_VALUES}`]: [{ body: [] }, { body: row(done) }],
  })
  const r = await shop.applyViaShop('d1', 'protection.set', { pump: PUMP }, { pollMs: 1 })
  expect(posts(ASSET_ATTRS)).toHaveLength(1)
  expect(posts(ASSET_ATTRS)[0].body).toEqual({
    [SHOP.request_key]: { request_id: RID, method: 'protection.set', params: { pump: PUMP } },
  })
  expect(r).toEqual({ ok: true, reply: { ok: true, pump: PUMP } })
  const poll = ff.calls.find((c) => c.path === ASSET_VALUES)!
  expect(poll.url).toContain(`keys=${SHOP.result_key}`)
})

// bench 2026-12-02: on plain http over the LAN (not localhost) the page is not a secure
// context and crypto.randomUUID is undefined; the save threw before anything was written
test('the request id does not need crypto.randomUUID (plain http on the LAN)', async () => {
  vi.restoreAllMocks()
  const saved = Object.getOwnPropertyDescriptor(crypto, 'randomUUID')
  Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
  try {
    const { shop, posts } = setup({ [`GET ${ASSET_VALUES}`]: { body: [] } })
    const r = await shop.applyViaShop('d1', 'protection.set', { pump: PUMP }, { pollMs: 1, waitMs: 5 })
    expect(posts(ASSET_ATTRS)).toHaveLength(1)
    const sentId = (posts(ASSET_ATTRS)[0].body as Record<string, { request_id: string }>)[SHOP.request_key].request_id
    expect(sentId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(r).toEqual({ ok: false, error: 'unknown_result', reply: null })
  } finally {
    if (saved) Object.defineProperty(crypto, 'randomUUID', saved)
    else delete (crypto as { randomUUID?: unknown }).randomUUID
  }
})

test('the asset is looked up by the board name and remembered for the next call', async () => {
  const done = { request_id: RID, ok: true, reply: { ok: true } }
  const { ff, shop } = setup({ [`GET ${ASSET_VALUES}`]: { body: row(done) } })
  await shop.applyViaShop('d1', 'protection.measure.set', { action: 'start' }, { pollMs: 1 })
  await shop.applyViaShop('d1', 'protection.measure.set', { action: 'stop' }, { pollMs: 1 })
  const lookup = ff.calls.filter((c) => c.path === '/api/tenant/assets')
  expect(lookup).toHaveLength(1)
  expect(decodeURIComponent(lookup[0].url)).toContain(`assetName=${ASSET_NAME}`)
  expect(ff.calls.filter((c) => c.path === '/api/device/d1')).toHaveLength(1)
})

test('a stale apply_result from an earlier request is ignored', async () => {
  const old = { request_id: 'old', ok: true, reply: { ok: true } }
  const { shop, posts } = setup({ [`GET ${ASSET_VALUES}`]: { body: row(old) } })
  const r = await shop.applyViaShop('d1', 'protection.set', { pump: PUMP }, { waitMs: 30, pollMs: 1 })
  expect(r).toEqual({ ok: false, error: 'unknown_result', reply: null })
  expect(posts(ASSET_ATTRS)).toHaveLength(1)
})

test('no result in time is unknown_result and nothing is sent again', async () => {
  const { shop, posts } = setup({ [`GET ${ASSET_VALUES}`]: { body: [] } })
  const r = await shop.applyViaShop('d1', 'protection.set', { pump: PUMP }, { waitMs: 5, pollMs: 1 })
  expect(r).toMatchObject({ ok: false, error: 'unknown_result' })
  expect(posts(ASSET_ATTRS)).toHaveLength(1)
})

test('a poll that fails does not stop the wait', async () => {
  const done = { request_id: RID, ok: true, reply: { ok: true } }
  const { shop } = setup({
    [`GET ${ASSET_VALUES}`]: [{ networkError: true }, { status: 500, body: {} }, { body: row(done) }],
  })
  expect(await shop.applyViaShop('d1', 'protection.set', { pump: PUMP }, { pollMs: 1 })).toMatchObject({ ok: true })
})

test('a board error in apply_result comes back as that error', async () => {
  const bad = { request_id: RID, ok: false, reply: { ok: false, error: 'value_out_of_range' }, error: 'value_out_of_range' }
  const { shop } = setup({ [`GET ${ASSET_VALUES}`]: { body: row(bad) } })
  expect(await shop.applyViaShop('d1', 'protection.set', { pump: PUMP }, { pollMs: 1 })).toEqual({
    ok: false, error: 'value_out_of_range', reply: { ok: false, error: 'value_out_of_range' },
  })
})

test('a failed result with no error code is rpc_failed', async () => {
  const bad = { request_id: RID, ok: false }
  const { shop } = setup({ [`GET ${ASSET_VALUES}`]: { body: row(bad) } })
  expect(await shop.applyViaShop('d1', 'protection.set', { pump: PUMP }, { pollMs: 1 })).toMatchObject({
    ok: false, error: 'rpc_failed',
  })
})

test('apply_result sent as JSON text is read the same', async () => {
  const done = { request_id: RID, ok: true, reply: { ok: true, x: 1 } }
  const { shop } = setup({ [`GET ${ASSET_VALUES}`]: { body: row(JSON.stringify(done)) } })
  expect(await shop.applyViaShop('d1', 'protection.set', { pump: PUMP }, { pollMs: 1 })).toEqual({
    ok: true, reply: { ok: true, x: 1 },
  })
})

test('a method that is not dangerous never goes through the shop path', async () => {
  const { ff, shop } = setup({})
  expect(await shop.applyViaShop('d1', 'pump.start', {})).toEqual({ ok: false, error: 'not_allowed', reply: null })
  expect(ff.calls).toHaveLength(0)
})

test('a board with no shop asset is no_shop_asset', async () => {
  const { shop, posts } = setup({ 'GET /api/tenant/assets': { status: 404, body: {} } })
  expect(await shop.applyViaShop('d1', 'protection.set', { pump: PUMP })).toEqual({
    ok: false, error: 'no_shop_asset', reply: null,
  })
  expect(posts(ASSET_ATTRS)).toHaveLength(0)
})

test('a rejected send of the request is unknown_result (it may have landed), other failures are rpc_failed', async () => {
  const a = setup({ [`POST ${ASSET_ATTRS}`]: { networkError: true } })
  expect(await a.shop.applyViaShop('d1', 'protection.set', { pump: PUMP })).toMatchObject({ error: 'unknown_result' })
  const b = setup({ [`POST ${ASSET_ATTRS}`]: { status: 400, body: {} } })
  expect(await b.shop.applyViaShop('d1', 'protection.set', { pump: PUMP })).toMatchObject({ error: 'rpc_failed' })
})

test.each([408, 500, 502, 503, 504])('HTTP %i writing the request is unknown_result: one POST, no polling', async (status) => {
  const { ff, shop, posts } = setup({ [`POST ${ASSET_ATTRS}`]: { status, body: {} }, [`GET ${ASSET_VALUES}`]: { body: [] } })
  expect(await shop.applyViaShop('d1', 'protection.set', { pump: PUMP }, { pollMs: 1 })).toEqual({
    ok: false, error: 'unknown_result', reply: null,
  })
  expect(posts(ASSET_ATTRS)).toHaveLength(1)
  expect(ff.calls.some((c) => c.path === ASSET_VALUES)).toBe(false)
})

test('the request POST has a 15 s timeout so a hung ThingsBoard ends as unknown_result', async () => {
  vi.useFakeTimers()
  try {
    localStorage.setItem('fp.jwt', 'J1')
    const fetchFn = vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return new Promise<Response>((_res, rej) => init.signal?.addEventListener('abort', () => rej(new DOMException('a', 'AbortError'))))
      }
      const body = url.includes('/api/device/') ? { id: { id: 'd1' }, name: 'fishpump-aa' } : { id: { id: 'as1' } }
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
    })
    const http = createHttp({ fetch: fetchFn as unknown as typeof fetch, storage: localStorage, onAuthLost: () => {} })
    const p = createShopPath(http).applyViaShop('d1', 'protection.set', { pump: PUMP })
    await vi.advanceTimersByTimeAsync(10)
    await vi.advanceTimersByTimeAsync(15_001)
    expect(await p).toEqual({ ok: false, error: 'unknown_result', reply: null })
  } finally {
    vi.useRealTimers()
  }
})

test('an auth loss while polling is rethrown', async () => {
  localStorage.setItem('fp.refresh', 'R1')
  const { shop } = setup({ [`GET ${ASSET_VALUES}`]: { status: 401, body: {} }, 'POST /api/auth/token': { status: 401, body: {} } })
  await expect(shop.applyViaShop('d1', 'protection.set', { pump: PUMP }, { pollMs: 1 })).rejects.toBeInstanceOf(AuthLostError)
})

test('a lookup that fails before anything is written stays network', async () => {
  const { shop, posts } = setup({ 'GET /api/device/d1': { networkError: true } })
  expect(await shop.applyViaShop('d1', 'protection.set', { pump: PUMP })).toMatchObject({ error: 'network' })
  expect(posts(ASSET_ATTRS)).toHaveLength(0)
})

// ---- ensureShopAsset against a small stateful ThingsBoard ----

const NULL_ID = '13814000-1dd2-11b2-8080-808080808080'

function tbState(init: { asset?: Record<string, unknown>; bench?: unknown; relation?: boolean; profile?: boolean } = {}) {
  const st = {
    asset: init.asset ?? null as Record<string, unknown> | null,
    relation: init.relation ?? false,
    attrs: new Map<string, Record<string, unknown>>(),
    log: [] as string[],
  }
  if (init.bench !== undefined) st.attrs.set('ASSET/as1', { [SHOP.bench_key]: init.bench })
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
  const fetch = (async (input: RequestInfo | URL, init2?: RequestInit) => {
    const u = new URL(String(input), 'http://app.test')
    const method = (init2?.method ?? 'GET').toUpperCase()
    const body = typeof init2?.body === 'string' ? JSON.parse(init2.body) : undefined
    st.log.push(`${method} ${u.pathname}`)
    if (method === 'GET' && u.pathname === '/api/tenant/assets') return st.asset ? json(200, st.asset) : json(404, {})
    if (method === 'GET' && u.pathname === '/api/assetProfiles') {
      return json(200, { data: init.profile === false ? [] : [{ id: { id: 'ap1' }, name: SHOP.asset_profile }], hasNext: false })
    }
    if (method === 'POST' && u.pathname === '/api/asset') {
      st.asset = { id: { id: 'as1', entityType: 'ASSET' }, name: body.name, assetProfileId: body.assetProfileId, customerId: { id: NULL_ID } }
      return json(200, st.asset)
    }
    if (method === 'DELETE' && u.pathname === '/api/customer/asset/as1') {
      st.asset = { ...st.asset, customerId: { id: NULL_ID } }
      return json(200, st.asset)
    }
    if (u.pathname === '/api/relation') {
      if (method === 'GET') return st.relation ? json(200, { type: SHOP.relation_type }) : json(404, {})
      if (method === 'POST') { st.relation = true; return json(200, {}) }
    }
    const m = u.pathname.match(/^\/api\/plugins\/telemetry\/(ASSET|DEVICE)\/([^/]+)\/(values\/)?attributes\/SERVER_SCOPE$/)
    if (m) {
      const k = `${m[1]}/${m[2]}`
      if (m[3]) {
        const have = st.attrs.get(k) ?? {}
        return json(200, u.searchParams.get('keys')!.split(',').filter((x) => x in have).map((key) => ({ key, value: have[key] })))
      }
      st.attrs.set(k, { ...(st.attrs.get(k) ?? {}), ...body })
      return json(200, null)
    }
    return json(404, { message: 'no route' })
  }) as typeof globalThis.fetch
  return { st, fetch }
}

function ensureSetup(init?: Parameters<typeof tbState>[0]) {
  localStorage.setItem('fp.jwt', 'J1')
  const tb = tbState(init)
  const http = createHttp({ fetch: tb.fetch, storage: localStorage, onAuthLost: () => {} })
  return { ...tb, shop: createShopPath(http) }
}

const DEVICE = { id: 'd1', name: 'fishpump-aa' }

test('ensureShopAsset twice makes one asset and one relation', async () => {
  const { st, shop } = ensureSetup()
  expect(await shop.ensureShopAsset(DEVICE)).toBe('as1')
  expect(await shop.ensureShopAsset(DEVICE)).toBe('as1')
  expect(st.log.filter((l) => l === 'POST /api/asset')).toHaveLength(1)
  expect(st.log.filter((l) => l === 'POST /api/relation')).toHaveLength(1)
  expect(st.asset).toMatchObject({ name: ASSET_NAME, assetProfileId: { id: 'ap1' } })
  expect(st.attrs.get('ASSET/as1')).toEqual({ [SHOP.bench_key]: false })
})

test('ensureShopAsset keeps bench_allow_direct when it is already set', async () => {
  const { st, shop } = ensureSetup({ asset: { id: { id: 'as1', entityType: 'ASSET' }, name: ASSET_NAME }, bench: true, relation: true })
  await shop.ensureShopAsset(DEVICE)
  expect(st.attrs.get('ASSET/as1')).toEqual({ [SHOP.bench_key]: true })
})

test('ensureShopAsset pulls an asset back from a customer and sets inactivityTimeout', async () => {
  const { st, shop } = ensureSetup({
    asset: { id: { id: 'as1', entityType: 'ASSET' }, name: ASSET_NAME, customerId: { id: 'c1' } }, bench: false, relation: true,
  })
  await shop.ensureShopAsset(DEVICE)
  expect(st.log).toContain('DELETE /api/customer/asset/as1')
  expect(st.attrs.get('DEVICE/d1')).toEqual({ inactivityTimeout: policy.inactivity_timeout_ms })
})

test('ensureShopAsset does not unassign an asset that already belongs to the tenant', async () => {
  const { st, shop } = ensureSetup({
    asset: { id: { id: 'as1', entityType: 'ASSET' }, name: ASSET_NAME, customerId: { id: NULL_ID } }, relation: true,
  })
  await shop.ensureShopAsset(DEVICE)
  expect(st.log.some((l) => l.startsWith('DELETE'))).toBe(false)
})

test('ensureShopAsset without the shop asset profile is no_asset_profile and creates nothing', async () => {
  const { st, shop } = ensureSetup({ profile: false })
  await expect(shop.ensureShopAsset(DEVICE)).rejects.toThrow('no_asset_profile')
  expect(st.log).not.toContain('POST /api/asset')
})

test('findShopAsset only reads: it finds the asset by board name, remembers it, and is null without one', async () => {
  const { ff, shop } = setup({})
  expect(await shop.findShopAsset('d1')).toBe('as1')
  expect(await shop.findShopAsset('d1')).toBe('as1')
  expect(ff.calls.every((c) => c.method === 'GET')).toBe(true)
  expect(ff.calls.filter((c) => c.path === '/api/tenant/assets')).toHaveLength(1)
  const none = setup({ 'GET /api/tenant/assets': { status: 404, body: {} } })
  expect(await none.shop.findShopAsset('d1')).toBeNull()
  expect(none.ff.calls.every((c) => c.method === 'GET')).toBe(true)
  const noDevice = setup({ 'GET /api/device/d1': { status: 404, body: {} } })
  expect(await noDevice.shop.findShopAsset('d1')).toBeNull()
})

test('findShopAsset lets other errors through', async () => {
  const { shop } = setup({ 'GET /api/tenant/assets': { status: 500, body: {} } })
  await expect(shop.findShopAsset('d1')).rejects.toBeTruthy()
})
