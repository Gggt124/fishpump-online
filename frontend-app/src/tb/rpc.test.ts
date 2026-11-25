import { createFakeFetch } from '@/test/fakeFetch'
import { createHttp } from './http'
import { rpcTwoWay } from './rpc'

const PATH = '/api/plugins/rpc/twoway/d1'

function setup(r: Parameters<ReturnType<typeof createFakeFetch>['route']>[1]) {
  localStorage.setItem('fp.jwt', 'J1')
  const ff = createFakeFetch({ [`POST ${PATH}`]: r })
  const http = createHttp({ fetch: ff.fetch, storage: localStorage, onAuthLost: () => {} })
  return { ff, http }
}

test('sends method, params and the timeout to the two-way endpoint', async () => {
  const { ff, http } = setup({ body: { ok: true } })
  await rpcTwoWay(http, 'd1', 'pump.start', undefined, { timeoutMs: 12000 })
  expect(ff.calls[0].body).toEqual({ method: 'pump.start', params: {}, timeout: 12000 })
})

test('reply with ok:true is ok', async () => {
  const { http } = setup({ body: { ok: true, x: 1 } })
  expect(await rpcTwoWay(http, 'd1', 'pump.start')).toEqual({ ok: true, reply: { ok: true, x: 1 } })
})

test('reply with ok:false carries the board error', async () => {
  const { http } = setup({ body: { ok: false, error: 'dry_run_locked' } })
  expect(await rpcTwoWay(http, 'd1', 'pump.start')).toEqual({
    ok: false, error: 'dry_run_locked', reply: { ok: false, error: 'dry_run_locked' },
  })
})

test('a reply that is not an object is rpc_failed', async () => {
  const { http } = setup({ body: 'hello' })
  expect(await rpcTwoWay(http, 'd1', 'pump.start')).toMatchObject({ ok: false, error: 'rpc_failed' })
})

test.each([408, 504])('HTTP %i is no_reply', async (status) => {
  const { http } = setup({ status, body: {} })
  expect(await rpcTwoWay(http, 'd1', 'pump.start')).toEqual({ ok: false, error: 'no_reply', reply: null })
})

test('no answer from ThingsBoard at all is no_reply', async () => {
  const { http } = setup({ hang: true })
  expect(await rpcTwoWay(http, 'd1', 'pump.start', {}, { timeoutMs: 10, graceMs: 10 })).toMatchObject({ error: 'no_reply' })
})

test('HTTP 409 is board_offline', async () => {
  const { http } = setup({ status: 409, body: {} })
  expect(await rpcTwoWay(http, 'd1', 'pump.start')).toMatchObject({ ok: false, error: 'board_offline' })
})

test('a network failure is network', async () => {
  const { http } = setup({ networkError: true })
  expect(await rpcTwoWay(http, 'd1', 'pump.start')).toMatchObject({ ok: false, error: 'network' })
})

test('other HTTP errors are rpc_failed', async () => {
  const { http } = setup({ status: 500, body: {} })
  expect(await rpcTwoWay(http, 'd1', 'pump.start')).toMatchObject({ ok: false, error: 'rpc_failed' })
})

test('a dangerous method is refused without any request', async () => {
  const { ff, http } = setup({ body: { ok: true } })
  const r = await rpcTwoWay(http, 'd1', 'protection.set', { pump: {} })
  expect(r).toEqual({ ok: false, error: 'not_allowed', reply: null })
  expect(ff.calls).toHaveLength(0)
})
