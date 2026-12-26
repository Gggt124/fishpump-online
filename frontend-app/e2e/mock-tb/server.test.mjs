import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, beforeEach, describe, it } from 'node:test'
import { WebSocket } from 'ws'
import { startMock } from './server.mjs'

let mock, base

const call = (path, { method = 'GET', body, jwt, headers = {} } = {}) =>
  fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(jwt ? { 'x-authorization': `Bearer ${jwt}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
const ctl = (path, body) => call('/__mock/' + path, { method: 'POST', body })
const login = (username = 'owner@e2e.test', password = 'e2e-owner-pass') =>
  call('/api/auth/login', { method: 'POST', body: { username, password } })
const ownerToken = async () => (await (await login()).json()).token

before(async () => {
  mock = await startMock({ port: 0 })
  base = `http://127.0.0.1:${mock.port}`
})
after(() => mock.close())
beforeEach(() => ctl('reset'))

describe('auth', () => {
  it('good credentials give a token pair', async () => {
    const res = await login()
    assert.equal(res.status, 200)
    const b = await res.json()
    assert.ok(b.token && b.refreshToken)
    const payload = JSON.parse(Buffer.from(b.token.split('.')[1], 'base64url').toString())
    assert.equal(payload.sub, 'owner@e2e.test')
    assert.equal(typeof payload.exp, 'number')
  })
  it('bad password is 401 with a message', async () => {
    const res = await login('owner@e2e.test', 'nope')
    assert.equal(res.status, 401)
    assert.ok((await res.json()).message)
  })
  it('locked account says locked', async () => {
    const res = await login('locked@e2e.test', 'anything')
    assert.equal(res.status, 401)
    assert.match((await res.json()).message, /locked/i)
  })
  it('/api/auth/user needs the jwt', async () => {
    const token = await ownerToken()
    const ok = await call('/api/auth/user', { jwt: token })
    assert.equal(ok.status, 200)
    const u = await ok.json()
    assert.equal(u.authority, 'TENANT_ADMIN')
    assert.equal(u.additionalInfo.fishpump_role, 'owner')
    assert.equal((await call('/api/auth/user')).status, 401)
    assert.equal((await call('/api/auth/user', { jwt: 'a.b.c' })).status, 401)
  })
  it('refresh rotates both tokens and rejects the old refresh token', async () => {
    const first = await (await login()).json()
    const res = await call('/api/auth/token', { method: 'POST', body: { refreshToken: first.refreshToken } })
    assert.equal(res.status, 200)
    const second = await res.json()
    assert.notEqual(second.refreshToken, first.refreshToken)
    assert.equal((await call('/api/auth/token', { method: 'POST', body: { refreshToken: first.refreshToken } })).status, 401)
  })
  it('jwtTtl makes tokens expire', async () => {
    await ctl('scenario', { name: 'jwtTtl', sec: -5 })
    const token = await ownerToken()
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 401)
  })
  it('refreshFails answers that status', async () => {
    const { refreshToken } = await (await login()).json()
    await ctl('scenario', { name: 'refreshFails', status: 503 })
    assert.equal((await call('/api/auth/token', { method: 'POST', body: { refreshToken } })).status, 503)
  })
  it('records logins without passwords', async () => {
    await login('owner@e2e.test', 'nope')
    await login()
    const logins = await (await call('/__mock/logins')).json()
    assert.deepEqual(logins, [{ username: 'owner@e2e.test', ok: false }, { username: 'owner@e2e.test', ok: true }])
  })
})

describe('data', () => {
  it('tenant device list has both ponds', async () => {
    const token = await ownerToken()
    const res = await call('/api/tenant/devices?pageSize=100&page=0&type=fishpump', { jwt: token })
    const b = await res.json()
    assert.equal(b.data.length, 2)
    assert.deepEqual(b.data.map((d) => d.id.id), ['pond-a', 'pond-b'])
    assert.equal(b.data[0].label, 'บ่อหน้าบ้าน')
  })
  it('customer sees the devices under their own customer id', async () => {
    const { token } = await (await login('customer@e2e.test', 'e2e-customer-pass')).json()
    const u = await (await call('/api/auth/user', { jwt: token })).json()
    const res = await call(`/api/customer/${u.customerId.id}/devices?pageSize=100&page=0&type=fishpump`, { jwt: token })
    assert.equal((await res.json()).data.length, 2)
    assert.equal((await call('/api/tenant/devices?pageSize=100&page=0', { jwt: token })).status, 403)
  })
  it('latest timeseries has pt100_temp_c as ThingsBoard strings', async () => {
    const token = await ownerToken()
    const b = await (await call('/api/plugins/telemetry/DEVICE/pond-a/values/timeseries', { jwt: token })).json()
    assert.equal(typeof b.pt100_temp_c[0].ts, 'number')
    assert.equal(typeof b.pt100_temp_c[0].value, 'string')
  })
  it('server attribute active and client attributes', async () => {
    const token = await ownerToken()
    const root = '/api/plugins/telemetry/DEVICE/pond-a/values/attributes'
    const s = await (await call(`${root}/SERVER_SCOPE?keys=active`, { jwt: token })).json()
    assert.equal(s.length, 1)
    assert.equal(s[0].key, 'active')
    assert.equal(s[0].value, true)
    const c = await (await call(`${root}/CLIENT_SCOPE`, { jwt: token })).json()
    assert.ok(c.find((r) => r.key === 'alarm_rules'))
  })
  it('history returns ascending points for the asked keys', async () => {
    const token = await ownerToken()
    const now = Date.now()
    const q = `keys=pt100_temp_c,relay1_on&startTs=${now - 3600_000}&endTs=${now}&limit=10000&orderBy=ASC&useStrictDataTypes=false`
    const b = await (await call(`/api/plugins/telemetry/DEVICE/pond-a/values/timeseries?${q}`, { jwt: token })).json()
    assert.ok(b.pt100_temp_c.length > 1)
    assert.ok(b.relay1_on.length >= 1)
    assert.ok(b.pt100_temp_c.every((p) => p.ts >= now - 3600_000 && p.ts <= now))
  })
  it('device control changes telemetry, age and active', async () => {
    const token = await ownerToken()
    await ctl('device', { id: 'pond-a', telemetry: { pt100_temp_c: 31.5 }, active: false, ageSec: 600 })
    const b = await (await call('/api/plugins/telemetry/DEVICE/pond-a/values/timeseries', { jwt: token })).json()
    assert.equal(b.pt100_temp_c[0].value, '31.5')
    assert.ok(Date.now() - b.pt100_temp_c[0].ts >= 599_000)
    const s = await (await call('/api/plugins/telemetry/DEVICE/pond-a/values/attributes/SERVER_SCOPE?keys=active', { jwt: token })).json()
    assert.equal(s[0].value, false)
  })
  it('alarms: active list and count since', async () => {
    const token = await ownerToken()
    const now = Date.now()
    await ctl('device', { id: 'pond-a', alarms: [{ type: 'rule_1', severity: 'CRITICAL', startTs: now - 1000, details: { name: 'ph', rule_id: 1 } }] })
    const l = await (await call('/api/alarm/DEVICE/pond-a?searchStatus=ACTIVE&pageSize=50&page=0&sortProperty=startTs&sortOrder=DESC', { jwt: token })).json()
    assert.equal(l.data.length, 1)
    assert.equal(l.data[0].acknowledged, false)
    const n = await (await call(`/api/v2/alarm/DEVICE/pond-a?typeList=rule_1&startTime=${now - 5000}&pageSize=1&page=0`, { jwt: token })).json()
    assert.equal(n.totalElements, 1)
    const none = await (await call(`/api/v2/alarm/DEVICE/pond-a?typeList=rule_2&startTime=${now - 5000}&pageSize=1&page=0`, { jwt: token })).json()
    assert.equal(none.totalElements, 0)
  })
  it('customer shop attributes', async () => {
    const { token } = await (await login('customer@e2e.test', 'e2e-customer-pass')).json()
    const u = await (await call('/api/auth/user', { jwt: token })).json()
    const rows = await (await call(`/api/plugins/telemetry/CUSTOMER/${u.customerId.id}/values/attributes/SERVER_SCOPE?keys=shop_name,shop_phone`, { jwt: token })).json()
    assert.deepEqual(rows.map((r) => r.key).sort(), ['shop_name', 'shop_phone'])
  })
  it('noauth endpoints', async () => {
    const p = await call('/api/noauth/userPasswordPolicy')
    assert.equal(p.status, 200)
    assert.ok((await p.json()).minimumLength > 0)
    assert.equal((await call('/api/noauth/resetPasswordByEmail', { method: 'POST', body: { email: 'x@y.z' } })).status, 200)
  })
})

describe('scenarios', () => {
  it('http500 then reset', async () => {
    const token = await ownerToken()
    await ctl('scenario', { name: 'http500' })
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 500)
    await ctl('reset')
    const t2 = await ownerToken()
    assert.equal((await call('/api/auth/user', { jwt: t2 })).status, 200)
  })
  it('up ends a down scenario but keeps issued tokens valid', async () => {
    const token = await ownerToken()
    await ctl('scenario', { name: 'down' })
    await assert.rejects(call('/api/auth/user', { jwt: token }))
    await ctl('scenario', { name: 'up' })
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 200)
  })
  it('html502 returns an html body', async () => {
    await ctl('scenario', { name: 'html502' })
    const res = await call('/api/noauth/userPasswordPolicy')
    assert.equal(res.status, 502)
    assert.match(res.headers.get('content-type'), /html/)
  })
  it('slow delays', async () => {
    await ctl('scenario', { name: 'slow', ms: 300 })
    const t = Date.now()
    await call('/api/noauth/userPasswordPolicy')
    assert.ok(Date.now() - t >= 280)
  })
  it('down destroys the socket but the control api and health still answer', async () => {
    await ctl('scenario', { name: 'down' })
    await assert.rejects(call('/api/noauth/userPasswordPolicy'))
    assert.equal((await call('/__mock/health')).status, 200)
  })
})

describe('rpc', () => {
  it('rejects a mistyped control call instead of silently accepting it', async () => {
    assert.equal((await ctl('rpc', { id: 'pond-a', mode: 'hnag' })).status, 400)
    assert.equal((await ctl('rpc', { id: 'pond-a' })).status, 400)
    assert.equal((await ctl('rpc', { id: 'pond-a', mode: { status: 200, body: {} } })).status, 200)
    assert.equal((await ctl('rpc', { id: 'pond-a', mode: 'ok' })).status, 200)
    assert.equal((await ctl('scenario', { name: 'jwtTtl' })).status, 400)
    assert.equal((await ctl('scenario', { name: 'jwtTtl', sec: 'abc' })).status, 400)
    assert.equal((await ctl('scenario', { name: 'slow' })).status, 400)
    assert.equal((await ctl('scenario', { name: 'slow', ms: 'x' })).status, 400)
    assert.equal((await ctl('scenario', { name: 'jwtTtl', sec: -5 })).status, 200)
    assert.equal((await ctl('scenario', { name: 'slow', ms: 0 })).status, 200)
  })
  const rpc = (jwt, method = 'pump.start') =>
    call('/api/plugins/rpc/twoway/pond-a', { method: 'POST', jwt, body: { method, params: {}, timeout: 15000 } })
  it('ok by default and recorded', async () => {
    const token = await ownerToken()
    const res = await rpc(token)
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { ok: true })
    const calls = await (await call('/__mock/calls')).json()
    assert.equal(calls.length, 1)
    assert.equal(calls[0].id, 'pond-a')
    assert.equal(calls[0].method, 'pump.start')
  })
  it('offline 409, error 500, custom, timeout 408', async () => {
    const token = await ownerToken()
    await ctl('rpc', { id: 'pond-a', mode: 'offline' })
    assert.equal((await rpc(token)).status, 409)
    await ctl('rpc', { id: 'pond-a', mode: 'error' })
    assert.equal((await rpc(token)).status, 500)
    await ctl('rpc', { id: 'pond-a', mode: { status: 200, body: { ok: false, error: 'dry_run_locked' } } })
    assert.deepEqual(await (await rpc(token)).json(), { ok: false, error: 'dry_run_locked' })
    await ctl('rpc', { id: 'pond-a', mode: 'timeout' })
    const t = Date.now()
    assert.equal((await rpc(token)).status, 408)
    assert.ok(Date.now() - t >= 900)
  })
})

describe('websocket', () => {
  const open = () =>
    new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${mock.port}/api/ws`)
      const frames = []
      ws.on('message', (m) => frames.push(JSON.parse(String(m))))
      ws.on('open', () => resolve({ ws, frames }))
      ws.on('error', reject)
    })
  const until = async (fn) => {
    for (let i = 0; i < 100; i++) {
      const v = fn()
      if (v) return v
      await new Promise((r) => setTimeout(r, 20))
    }
    throw new Error('timed out')
  }
  const subscribeAll = (ws, token) =>
    ws.send(JSON.stringify({
      authCmd: { cmdId: 0, token },
      cmds: [
        { type: 'TIMESERIES', entityType: 'DEVICE', entityId: 'pond-a', scope: 'LATEST_TELEMETRY', cmdId: 1 },
        { type: 'ATTRIBUTES', entityType: 'DEVICE', entityId: 'pond-a', scope: 'CLIENT_SCOPE', cmdId: 2 },
        { type: 'ATTRIBUTES', entityType: 'DEVICE', entityId: 'pond-a', scope: 'SERVER_SCOPE', keys: 'active', cmdId: 3 },
      ],
    }))

  it('first frames per subscription, then pushes', async () => {
    const token = await ownerToken()
    const { ws, frames } = await open()
    subscribeAll(ws, token)
    const f1 = await until(() => frames.find((f) => f.subscriptionId === 1))
    assert.equal(typeof f1.data.pt100_temp_c[0][0], 'number')
    assert.equal(typeof f1.data.pt100_temp_c[0][1], 'string')
    await until(() => frames.find((f) => f.subscriptionId === 2))
    const f3 = await until(() => frames.find((f) => f.subscriptionId === 3))
    assert.ok(f3.data.active)
    frames.length = 0
    await ctl('push', { id: 'pond-a', telemetry: { water_ph: 6.1 } })
    const p = await until(() => frames.find((f) => f.subscriptionId === 1))
    assert.equal(p.data.water_ph[0][1], '6.1')
    ws.close()
  })
  it('down closes open sockets and refuses new ones', async () => {
    const token = await ownerToken()
    const { ws, frames } = await open()
    subscribeAll(ws, token)
    await until(() => frames.length)
    const closed = new Promise((r) => ws.on('close', r))
    await ctl('scenario', { name: 'down' })
    await closed
    await assert.rejects(open())
  })
  it('rpcEffect pushes telemetry after a successful rpc', async () => {
    const token = await ownerToken()
    const { ws, frames } = await open()
    subscribeAll(ws, token)
    await until(() => frames.find((f) => f.subscriptionId === 1))
    frames.length = 0
    await ctl('rpcEffect', { id: 'pond-a', method: 'pump.start', telemetry: { relay1_on: true, flow_on: true } })
    await call('/api/plugins/rpc/twoway/pond-a', { method: 'POST', jwt: token, body: { method: 'pump.start', params: {}, timeout: 15000 } })
    const p = await until(() => frames.find((f) => f.subscriptionId === 1))
    assert.equal(p.data.relay1_on[0][1], 'true')
    ws.close()
  })
})

describe('plan 3b: history, alarms, user settings, password, board settings', () => {
  const rpc = async (token, method, params = {}) =>
    (await call('/api/plugins/rpc/twoway/pond-a', { method: 'POST', jwt: token, body: { method, params, timeout: 5000 } })).json()
  const attrs = async (token, scope = 'CLIENT_SCOPE') =>
    Object.fromEntries((await (await call(`/api/plugins/telemetry/DEVICE/pond-a/values/attributes/${scope}`, { jwt: token })).json()).map((r) => [r.key, r.value]))
  const eventually = async (check) => {
    for (let i = 0; i < 100; i++) {
      if (await check()) return
      await new Promise((r) => setTimeout(r, 50))
    }
    assert.fail('timed out waiting')
  }

  it('aggregated timeseries: AVG/MIN/MAX per bucket, stamped mid-bucket, empty buckets left out', async () => {
    const token = await ownerToken()
    const start = 1_000_000_000_000
    const hour = 3_600_000
    await ctl('history', {
      id: 'pond-a', key: 'water_ph',
      points: [[start + 10, 7], [start + 20, 9], [start + 2 * hour + 5, 8]], // bucket 0 has two points, bucket 1 none, bucket 2 one
    })
    const get = async (agg) =>
      (await (await call(`/api/plugins/telemetry/DEVICE/pond-a/values/timeseries?keys=water_ph&startTs=${start}&endTs=${start + 3 * hour}&interval=${hour}&intervalType=MILLISECONDS&agg=${agg}&limit=1000`, { jwt: token })).json()).water_ph
    assert.deepEqual(await get('AVG'), [{ ts: start + hour / 2, value: '8' }, { ts: start + 2 * hour + hour / 2, value: '8' }])
    assert.equal((await get('MIN'))[0].value, '7')
    assert.equal((await get('MAX'))[0].value, '9')
    await ctl('history', { id: 'pond-a', key: 'water_ph', points: null })
    const none = await (await call(`/api/plugins/telemetry/DEVICE/pond-a/values/timeseries?keys=water_ph&startTs=${start}&endTs=${start + hour}&interval=${hour}&agg=AVG`, { jwt: token })).json()
    assert.deepEqual(none, {})
  })

  it('v2 alarm list filters by statusList and the ack endpoint sets acknowledged', async () => {
    const token = await ownerToken()
    const now = Date.now()
    await ctl('device', {
      id: 'pond-a',
      alarms: [
        { id: 'a1', type: 'rule_1', severity: 'MAJOR', startTs: now - 2000 },
        { id: 'a2', type: 'rule_2', severity: 'MAJOR', startTs: now - 1000, cleared: true, clearTs: now - 500 },
      ],
    })
    const cleared = await (await call(`/api/v2/alarm/DEVICE/pond-a?statusList=CLEARED&startTime=${now - 5000}&pageSize=50&page=0`, { jwt: token })).json()
    assert.deepEqual(cleared.data.map((a) => a.id.id), ['a2'])
    assert.equal(cleared.data[0].clearTs, now - 500)
    const res = await call('/api/alarm/a1/ack', { method: 'POST', jwt: token })
    assert.equal(res.status, 200)
    const active = await (await call('/api/alarm/DEVICE/pond-a?searchStatus=ACTIVE&pageSize=50&page=0', { jwt: token })).json()
    assert.equal(active.data[0].acknowledged, true)
    assert.deepEqual(await (await call('/__mock/acks')).json(), [{ alarmId: 'a1', email: 'owner@e2e.test' }])
    assert.equal((await call('/api/alarm/nope/ack', { method: 'POST', jwt: token })).status, 404)
  })

  it('user settings are kept per user and a PUT merges into them', async () => {
    const owner = await ownerToken()
    const { token: cust } = await (await login('customer@e2e.test', 'e2e-customer-pass')).json()
    const { token: newCust } = await (await login('newcustomer@e2e.test', 'e2e-customer-pass')).json()
    assert.deepEqual(await (await call('/api/user/settings', { jwt: owner })).json(), {})
    assert.deepEqual(await (await call('/api/user/settings', { jwt: newCust })).json(), {})
    await call('/api/user/settings', { method: 'PUT', jwt: owner, body: { fishpump: { theme: 'dark' } } })
    await call('/api/user/settings', { method: 'PUT', jwt: owner, body: { other: 1 } })
    assert.deepEqual(await (await call('/api/user/settings', { jwt: owner })).json(), { fishpump: { theme: 'dark' }, other: 1 })
    assert.deepEqual(await (await call('/api/user/settings', { jwt: newCust })).json(), {})
    assert.deepEqual(await (await call('/api/user/settings', { jwt: cust })).json(), { fishpump: { onboarded_at: 1_760_000_000_000 } })
  })

  it('changePassword: a wrong current password is 400, the right one gives new tokens and the old password stops working until reset', async () => {
    const token = await ownerToken()
    const bad = await call('/api/auth/changePassword', { method: 'POST', jwt: token, body: { currentPassword: 'wrong', newPassword: 'brand-new-test-pw' } })
    assert.equal(bad.status, 400)
    assert.equal((await bad.json()).message, "Current password doesn't match!")
    const ok = await call('/api/auth/changePassword', { method: 'POST', jwt: token, body: { currentPassword: 'e2e-owner-pass', newPassword: 'brand-new-test-pw' } })
    assert.equal(ok.status, 200)
    const pair = await ok.json()
    assert.ok(pair.token && pair.refreshToken)
    assert.equal((await login('owner@e2e.test', 'e2e-owner-pass')).status, 401)
    assert.equal((await login('owner@e2e.test', 'brand-new-test-pw')).status, 200)
    await ctl('reset')
    assert.equal((await login()).status, 200)
  })

  it('pump.config.set merges into cfg_pump, keeps the polarity and refuses a different one or an oversized request', async () => {
    const token = await ownerToken()
    const cfg = { water_set1_on: 1800, water_set1_off: 1800, water_set2_on: 600, water_set2_off: 3000, water_set1_start_phase: 'on', water_set2_start_phase: 'off', water_auto_start: true, relay1_polarity: 'active_low', gpio: 16 }
    await ctl('device', { id: 'pond-a', attributes: { cfg_pump: cfg } })
    const { gpio, ...writable } = cfg
    const r = await rpc(token, 'pump.config.set', { ...writable, water_set1_on: 900 })
    assert.equal(r.ok, true)
    assert.equal(r.water_set1_on, 900)
    assert.equal((await attrs(token)).cfg_pump.water_set1_on, 900)
    assert.equal((await attrs(token)).cfg_pump.gpio, gpio)
    assert.equal((await rpc(token, 'pump.config.set', { ...writable, relay1_polarity: 'active_high' })).error, 'read_only_field')
    assert.equal((await rpc(token, 'pump.config.set', { ...cfg, pad: 'x'.repeat(600) })).error, 'invalid_body')
    assert.equal((await rpc(token, 'pump.config.set', { ...writable, water_set1_on: 1 })).error, 'duration_out_of_range')
  })

  it('alarms.rules.set gives a new rule an id (>=13), replaces by id, and alarms.rules.delete removes it', async () => {
    const token = await ownerToken()
    const made = await rpc(token, 'alarms.rules.set', { name: 'x', signal: 'water_ph', condition: 'outside', lo: 7, hi: 8 })
    assert.equal(made.ok, true)
    assert.equal(made.rule.id, 13) // presets are 1..12; firmware assigns 13+ automatically
    const again = await rpc(token, 'alarms.rules.set', { id: 1, name: 'y', signal: 'water_ph', condition: 'outside', lo: 6.5, hi: 8 })
    assert.equal(again.rule.id, 1)
    const rules = (await attrs(token)).alarm_rules
    assert.equal(rules.length, 3)
    assert.equal(rules.find((r) => r.id === 1).lo, 6.5)
    assert.equal((await rpc(token, 'alarms.rules.set', { id: 99, signal: 's', condition: 'outside' })).error, 'not_found')
    assert.equal((await rpc(token, 'alarms.rules.delete', { id: 13 })).ok, true)
    assert.equal((await attrs(token)).alarm_rules.some((r) => r.id === 13), false)
    assert.equal((await rpc(token, 'alarms.rules.delete', { id: 13 })).error, 'not_found')
    assert.equal((await rpc(token, 'alarms.ack', { id: 3 })).ok, true)
  })

  it('wifi: scan lists networks, forget refuses the one in use, connect is staged then the board restarts onto the new network or rolls back', async () => {
    const token = await ownerToken()
    await ctl('device', { id: 'pond-a', attributes: { wifi: { ssid: 'Home', ip: '192.168.1.20', auto: true, profiles: [{ ssid: 'Home', connected: true }, { ssid: 'Old', connected: false }] } } })
    assert.equal((await rpc(token, 'wifi.scan')).networks.length, 2)
    assert.equal((await rpc(token, 'wifi.profiles.forget', { ssid: 'Home' })).error, 'in_use')
    assert.equal((await rpc(token, 'wifi.profiles.forget', { ssid: 'Old' })).ok, true)
    assert.deepEqual((await attrs(token)).wifi.profiles.map((p) => p.ssid), ['Home'])

    await ctl('wifiOutcome', { mode: 'joined', delayMs: 400 })
    const r = await rpc(token, 'wifi.connect', { ssid: 'Koi-Shed-2G', password: 'test-wifi-pass' })
    assert.deepEqual(r, { ok: true, staged: true })
    await eventually(async () => (await attrs(token, 'SERVER_SCOPE')).active === false)
    await eventually(async () => (await attrs(token)).wifi.ssid === 'Koi-Shed-2G')
    await eventually(async () => (await attrs(token, 'SERVER_SCOPE')).active === true)

    await ctl('wifiOutcome', { mode: 'rollback', delayMs: 400 })
    await rpc(token, 'wifi.connect', { ssid: 'Neighbour-Net', password: 'test-wifi-pass' })
    await eventually(async () => (await attrs(token, 'SERVER_SCOPE')).active === false)
    await eventually(async () => (await attrs(token, 'SERVER_SCOPE')).active === true)
    assert.equal((await attrs(token)).wifi.ssid, 'Koi-Shed-2G')
  })
})

describe('plan 3c: the shop side', () => {
  const policy = JSON.parse(readFileSync(new URL('../../../thingsboard/rpc_policy.json', import.meta.url), 'utf8'))
  const SHOP = policy.shop
  const COOLING = {
    points: [{ temp_c: 26, temp_c_x10: 260, output_mv: 0, output_volts: 0 }, { temp_c: 28, temp_c_x10: 280, output_mv: 10000, output_volts: 10 }],
    curve_type: 'linear', auto_enable: true, min_off_sec: 180, test_timeout_sec: 60, mode: 'auto', cooling_relay_polarity: 'active_low',
    limits: { min_off_sec_min: 120, min_off_sec_max: 86400, min_points: 2, max_points: 8, max_output_mv: 10000 },
  }
  const eventually = async (check, tries = 160) => {
    for (let i = 0; i < tries; i++) {
      const v = await check()
      if (v) return v
      await new Promise((r) => setTimeout(r, 50))
    }
    assert.fail('timed out waiting')
  }
  const as = async (email, password) => (await (await login(email, password)).json()).token
  const customerToken = () => as('customer@e2e.test', 'e2e-customer-pass')
  const get = async (token, path) => (await call(path, { jwt: token })).json()
  const post = (token, path, body) => call(path, { method: 'POST', jwt: token, body })

  /** a bound board: asset shop-pond-a with its relation, like ensureShopAsset leaves it */
  async function bind(token, deviceName = 'pond-a') {
    const asset = await (await post(token, '/api/asset', { name: `${SHOP.asset_name_prefix}${deviceName}`, label: deviceName })).json()
    const id = asset.id.id
    await post(token, '/api/relation', { from: { id, entityType: 'ASSET' }, to: { id: deviceName, entityType: 'DEVICE' }, type: SHOP.relation_type, typeGroup: 'COMMON' })
    return id
  }
  const request = async (token, assetId, method, params, requestId = `r-${Math.random()}`) => {
    await post(token, `/api/plugins/telemetry/ASSET/${assetId}/attributes/SERVER_SCOPE`, { [SHOP.request_key]: { request_id: requestId, method, params } })
    return eventually(async () => {
      const rows = await get(token, `/api/plugins/telemetry/ASSET/${assetId}/values/attributes/SERVER_SCOPE?keys=${SHOP.result_key}`)
      const v = rows.find((r) => r.key === SHOP.result_key)?.value
      return v?.request_id === requestId ? v : null
    })
  }

  it('a customer is refused the shop routes', async () => {
    const owner = await ownerToken()
    const assetId = await bind(owner)
    const c = await customerToken()
    for (const [method, path] of [
      ['GET', '/api/tenant/assets?assetName=shop-pond-a'], ['GET', '/api/assetProfiles?pageSize=10&page=0'], ['GET', '/api/customers?pageSize=10&page=0'],
      ['GET', '/api/users?pageSize=10&page=0'], ['GET', '/api/tenant/deviceInfos?pageSize=10&page=0'], ['GET', '/api/device/pond-a'], ['GET', '/api/otaPackages?pageSize=5&page=0'],
      ['GET', '/api/plugins/telemetry/TENANT/e2e00000-0000-4000-8000-000000000001/values/attributes/SERVER_SCOPE'],
      ['GET', `/api/plugins/telemetry/ASSET/${assetId}/values/attributes/SERVER_SCOPE`],
      ['POST', '/api/device'],
    ]) {
      const res = await call(path, { method, jwt: c, body: method === 'POST' ? {} : undefined })
      assert.equal(res.status, 403, `${method} ${path}`)
    }
    const seen = (await (await call('/__mock/requests')).json()).filter((r) => r.authority === 'CUSTOMER_USER')
    assert.ok(seen.length >= 10)
  })

  it('the shop path: a request becomes a board call after the chain checked it, and apply_result comes 300 ms later', async () => {
    const owner = await ownerToken()
    await ctl('device', { id: 'pond-a', attributes: { cfg_cooling: COOLING } })
    const assetId = await bind(owner)
    const t0 = Date.now()
    const r = await request(owner, assetId, 'protection.set', { pump: { enabled: true, prime_sec: 20, dry_trip_sec: 8, retry_wait_min: 4, retry_backoff: false, max_retries: 2 } })
    assert.equal(r.ok, true)
    assert.ok(Date.now() - t0 >= 250, 'the result is not instant')
    const attrs = await get(owner, '/api/plugins/telemetry/DEVICE/pond-a/values/attributes/CLIENT_SCOPE?keys=cfg_protection')
    assert.equal(attrs[0].value.pump.prime_sec, 20)
    const calls = await (await call('/__mock/calls')).json()
    assert.deepEqual(calls.map((c) => [c.method, c.via]), [['protection.set', 'shop']])
    // the board's own refusal comes back as the board's code
    const bad = await request(owner, assetId, 'protection.set', { pump: { enabled: true, prime_sec: 999, dry_trip_sec: 8, retry_wait_min: 4, retry_backoff: false, max_retries: 2 } })
    assert.deepEqual([bad.ok, bad.error], [false, 'out_of_range'])
    // the chain's own refusals
    assert.equal((await request(owner, assetId, 'protection.set', 'not an object')).error, 'bad_request')
    await ctl('device', { id: 'pond-a', active: false })
    assert.equal((await request(owner, assetId, 'protection.set', { pump: {} })).error, 'board_offline')
    const lone = await (await post(owner, '/api/asset', { name: 'shop-unbound' })).json()
    assert.equal((await request(owner, lone.id.id, 'protection.set', { pump: {} })).error, 'no_board')
  })

  it('shopNoReply drops the request: no result is written and the board is not asked', async () => {
    const owner = await ownerToken()
    const assetId = await bind(owner)
    await ctl('shopNoReply', { on: true })
    await post(owner, `/api/plugins/telemetry/ASSET/${assetId}/attributes/SERVER_SCOPE`, { [SHOP.request_key]: { request_id: 'x', method: 'protection.set', params: {} } })
    await new Promise((r) => setTimeout(r, 700))
    assert.deepEqual(await get(owner, `/api/plugins/telemetry/ASSET/${assetId}/values/attributes/SERVER_SCOPE?keys=${SHOP.result_key}`), [])
  })

  it('a dangerous method sent straight to the board is dropped: logged as dropped and answered 408 after a wait', async () => {
    const owner = await ownerToken()
    const t0 = Date.now()
    const res = await post(owner, '/api/plugins/rpc/twoway/pond-a', { method: 'protection.set', params: { pump: {} }, timeout: 15000 })
    assert.equal(res.status, 408)
    assert.ok(Date.now() - t0 >= 900)
    await post(owner, '/api/plugins/rpc/twoway/pond-a', { method: 'cooling.mode.set', params: { mode: 'auto' } })
    const calls = await (await call('/__mock/calls')).json()
    assert.deepEqual(calls.map((c) => [c.method, c.via, c.dropped === true]), [['protection.set', 'direct', true], ['cooling.mode.set', 'direct', false]])
    assert.equal((await post(owner, '/api/plugins/rpc/twoway/pond-a', { method: 'cooling.mode.set', params: { mode: 'test_on' } })).status, 408)
  })

  it('measure: running for 3 s, then done with the suggested seconds; stop stops', async () => {
    const owner = await ownerToken()
    const assetId = await bind(owner)
    const get_ = async () => (await (await post(owner, '/api/plugins/rpc/twoway/pond-a', { method: 'protection.measure.get', params: {} })).json())
    const set = async (action) => (await request(owner, assetId, 'protection.measure.set', { action })).reply
    assert.equal((await get_()).state, 'idle')
    await ctl('measure', { id: 'pond-a', suggested: 18 })
    assert.equal((await set('start')).state, 'running')
    await new Promise((r) => setTimeout(r, 3200))
    assert.deepEqual(await get_(), { ok: true, state: 'done', elapsed_ms: 3000, suggested_prime_sec: 18 })
    await set('start')
    assert.equal((await set('stop')).state, 'stopped')
    assert.equal((await request(owner, assetId, 'protection.measure.set', { action: 'dance' })).error, 'missing_or_invalid_field')
  })

  it('cooling.config.set checks points, polarity, rest time and test mode, then stores the curve', async () => {
    const owner = await ownerToken()
    await ctl('device', { id: 'pond-a', attributes: { cfg_cooling: COOLING } })
    const assetId = await bind(owner)
    const rpc = async (params) => {
      const r = await request(owner, assetId, 'cooling.config.set', params)
      return { ok: r.ok, error: r.error }
    }
    const good = { points: [{ temp_c_x10: 250, output_mv: 0 }, { temp_c_x10: 270, output_mv: 5000 }, { temp_c_x10: 290, output_mv: 10000 }], min_off_sec: 300, cooling_relay_polarity: 'active_low', mode: 'auto' }
    assert.equal((await rpc({ ...good, cooling_relay_polarity: 'active_high' })).error, 'read_only_field')
    assert.equal((await rpc({ ...good, mode: 'test_on' })).error, 'test_mode_not_persistent')
    assert.equal((await rpc({ ...good, points: [good.points[0]] })).error, 'points_out_of_range')
    assert.equal((await rpc({ ...good, points: [good.points[1], good.points[0]] })).error, 'points_not_increasing')
    assert.equal((await rpc({ ...good, min_off_sec: 10 })).error, 'duration_out_of_range')
    assert.equal((await rpc(good)).ok, true)
    const stored = (await get(owner, '/api/plugins/telemetry/DEVICE/pond-a/values/attributes/CLIENT_SCOPE?keys=cfg_cooling'))[0].value
    assert.deepEqual(stored.points.map((p) => [p.temp_c, p.output_mv, p.output_volts]), [[25, 0, 0], [27, 5000, 5], [29, 10000, 10]])
    assert.equal(stored.min_off_sec, 300)
  })

  it('customers and accounts: a new customer, an invite with mail off (400) then without, the link activates the account', async () => {
    const owner = await ownerToken()
    const made = await (await post(owner, '/api/customer', { title: 'คุณใหม่', phone: '0800000000', email: 'new@e2e.test' })).json()
    const cid = made.id.id
    assert.equal((await post(owner, '/api/customer', { title: 'คุณใหม่' })).status, 400)
    assert.equal((await post(owner, `/api/customer/${cid}/device/pond-b`)).status, 200)
    await ctl('mailServer', { mode: 'off' })
    const body = { email: 'new@e2e.test', firstName: 'คุณใหม่', authority: 'CUSTOMER_USER', customerId: { id: cid, entityType: 'CUSTOMER' } }
    const refused = await post(owner, '/api/user?sendActivationMail=true', body)
    assert.equal(refused.status, 500)
    assert.equal((await refused.json()).message, "Couldn't send user activation email")
    assert.equal((await get(owner, `/api/customer/${cid}/users?pageSize=10&page=0`)).data.length, 0)
    const user = await (await post(owner, '/api/user?sendActivationMail=false', body)).json()
    assert.equal('userCredentialsEnabled' in user.additionalInfo, false)
    assert.equal('lastLoginTs' in user.additionalInfo, false)
    assert.equal((await post(owner, '/api/user?sendActivationMail=false', body)).status, 400)
    assert.equal((await call(`/api/user/${user.id.id}/activationLink`, { jwt: owner, headers: { Accept: 'application/json' } })).status, 406)
    const link = (await get(owner, `/api/user/${user.id.id}/activationLinkInfo`)).value
    const token = new URL(link).searchParams.get('activateToken')
    assert.equal((await login('new@e2e.test', 'anything-1')).status, 401)
    const activated = await call('/api/noauth/activate', { method: 'POST', body: { activateToken: token, password: 'e2e-new-pass' } })
    assert.equal(activated.status, 200)
    assert.equal((await call('/api/noauth/activate', { method: 'POST', body: { activateToken: token, password: 'e2e-new-pass' } })).status, 400)
    const t = await as('new@e2e.test', 'e2e-new-pass')
    const me = await get(t, '/api/auth/user')
    assert.equal(me.customerId.id, cid)
    assert.deepEqual((await get(t, `/api/customer/${cid}/devices?pageSize=10&page=0`)).data.map((d) => d.id.id), ['pond-b'])
    // like CE 4.3.1: the list row has no login state, GET /api/user/{id} has it
    const row = (await call(`/api/customer/${cid}/users?pageSize=10&page=0`, { jwt: owner }).then((r) => r.json())).data[0]
    assert.equal('lastLoginTs' in row.additionalInfo, false)
    assert.equal('userCredentialsEnabled' in row.additionalInfo, false)
    const full = await get(owner, `/api/user/${user.id.id}`)
    assert.equal(full.additionalInfo.lastLoginTs > 0, true)
    assert.equal(full.additionalInfo.userCredentialsEnabled, true)
    assert.equal((await call('/api/user/no-such-user', { jwt: owner })).status, 404)
    // mail on: the invite is "sent" and the link can be read from the mock
    await ctl('mailServer', { mode: 'on' })
    await post(owner, '/api/user?sendActivationMail=true', { email: 'tech@e2e.test', firstName: 'ช่าง', authority: 'TENANT_ADMIN', tenantId: { id: 'x', entityType: 'TENANT' }, additionalInfo: { fishpump_role: 'technician' } })
    const mails = await (await call('/__mock/mails')).json()
    assert.equal(mails.at(-1).to, 'tech@e2e.test')
    assert.match(mails.at(-1).link, /\/login\/createPassword\?activateToken=act-/)
    const admins = (await get(owner, '/api/users?pageSize=100&page=0')).data.filter((u) => u.authority === 'TENANT_ADMIN').map((u) => [u.email, u.additionalInfo.fishpump_role])
    assert.deepEqual(admins, [['owner@e2e.test', 'owner'], ['technician@e2e.test', 'technician'], ['tech@e2e.test', 'technician']])
    const techId = (await get(owner, '/api/users?pageSize=100&page=0')).data.find((u) => u.email === 'tech@e2e.test').id.id
    assert.equal((await call(`/api/user/${techId}`, { method: 'DELETE', jwt: owner })).status, 200)
    assert.equal((await call(`/api/user/${techId}`, { method: 'DELETE', jwt: owner })).status, 404)
  })

  it('shop and customer attributes are kept apart; the technician account signs in', async () => {
    const owner = await ownerToken()
    const tenant = (await get(owner, '/api/auth/user')).tenantId.id
    // like CE 4.3.1: the tenant admin reads the tenant attributes but a write is refused, so the profile goes on an asset
    const refused = await post(owner, `/api/plugins/telemetry/TENANT/${tenant}/attributes/SERVER_SCOPE`, { shop_name: 'ร้านใหม่' })
    assert.equal(refused.status, 403)
    const rows = await get(owner, `/api/plugins/telemetry/TENANT/${tenant}/values/attributes/SERVER_SCOPE?keys=shop_name,shop_phone,shop_server`)
    assert.equal(Object.fromEntries(rows.map((r) => [r.key, r.value])).shop_name, 'ร้านปลาคราฟ')
    const profile = await (await post(owner, '/api/asset', { name: 'fishpump-shop-profile', type: 'fishpump_shop_profile' })).json()
    assert.equal(profile.type, 'fishpump_shop_profile')
    await post(owner, `/api/plugins/telemetry/ASSET/${profile.id.id}/attributes/SERVER_SCOPE`, { shop_name: 'ร้านใหม่', shop_phone: 'tel:0899999999', shop_server: 's.e2e.test' })
    assert.deepEqual(await (await call('/__mock/tenant')).json(), { shop_name: 'ร้านใหม่', shop_phone: 'tel:0899999999', shop_server: 's.e2e.test' })
    const c = await customerToken()
    const mine = (await get(c, '/api/plugins/telemetry/CUSTOMER/e2e00000-0000-4000-8000-000000000002/values/attributes/SERVER_SCOPE?keys=shop_name,shop_phone'))
    assert.equal(mine.find((r) => r.key === 'shop_phone').value, '0812345678', 'the tenant write did not touch the customer')
    await post(owner, '/api/plugins/telemetry/CUSTOMER/e2e00000-0000-4000-8000-000000000002/attributes/SERVER_SCOPE', { shop_phone: 'tel:0899999999' })
    const after = (await get(c, '/api/plugins/telemetry/CUSTOMER/e2e00000-0000-4000-8000-000000000002/values/attributes/SERVER_SCOPE?keys=shop_phone'))
    assert.equal(after[0].value, 'tel:0899999999')
    // like CE 4.3.1 (bench 2026-12-03): digits-only text is stored as a number, on customers and assets alike
    await post(owner, '/api/plugins/telemetry/CUSTOMER/e2e00000-0000-4000-8000-000000000002/attributes/SERVER_SCOPE', { shop_phone: '0899999999', shop_name: '1669' })
    const cast = (await get(c, '/api/plugins/telemetry/CUSTOMER/e2e00000-0000-4000-8000-000000000002/values/attributes/SERVER_SCOPE?keys=shop_name,shop_phone'))
    assert.deepEqual(Object.fromEntries(cast.map((r) => [r.key, r.value])), { shop_name: 1669, shop_phone: 899999999 })
    await post(owner, `/api/plugins/telemetry/ASSET/${profile.id.id}/attributes/SERVER_SCOPE`, { shop_phone: '0899999999', shop_server: '+66.1-2' })
    assert.deepEqual(await (await call('/__mock/tenant')).json(), { shop_name: 'ร้านใหม่', shop_phone: 899999999, shop_server: '+66.1-2' })
    const tech = await as('technician@e2e.test', 'e2e-technician-pass')
    const me = await get(tech, '/api/auth/user')
    assert.deepEqual([me.authority, me.additionalInfo.fishpump_role], ['TENANT_ADMIN', 'technician'])
  })

  it('register: a new board is listed at once, active after 2 s, with a first value after 4 s', async () => {
    const owner = await ownerToken()
    assert.equal((await ctl('register', { name: 'fp-new1' })).status, 200)
    const list = (await get(owner, '/api/tenant/deviceInfos?pageSize=100&page=0&sortProperty=createdTime&sortOrder=DESC')).data
    assert.equal(list[0].name, 'fp-new1')
    assert.equal(list[0].customerId.id, '13814000-1dd2-11b2-8080-808080808080')
    const active = async () => (await get(owner, '/api/plugins/telemetry/DEVICE/fp-new1/values/attributes/SERVER_SCOPE?keys=active'))[0].value
    assert.equal(await active(), false)
    assert.deepEqual(await get(owner, '/api/plugins/telemetry/DEVICE/fp-new1/values/timeseries'), {})
    await eventually(async () => (await active()) === true)
    assert.deepEqual(await get(owner, '/api/plugins/telemetry/DEVICE/fp-new1/values/timeseries'), {})
    await eventually(async () => Object.keys(await get(owner, '/api/plugins/telemetry/DEVICE/fp-new1/values/timeseries')).length > 0, 120)
  })

  it('firmware: assigning a package queues the job, then the board steps to UPDATED or rolls back', async () => {
    const owner = await ownerToken()
    const pkgs = (await get(owner, '/api/otaPackages?pageSize=100&page=0')).data
    assert.equal(pkgs[0].version, '0.6.0')
    await ctl('device', { id: 'pond-a', attributes: { tb_link: { fw_version: '0.5.0' } } })
    await ctl('otaOutcome', { id: 'pond-b', mode: 'rollback' })
    for (const id of ['pond-a', 'pond-b']) {
      const dev = await get(owner, `/api/device/${id}`)
      assert.equal((await post(owner, '/api/device', { ...dev, firmwareId: { id: pkgs[0].id.id, entityType: 'OTA_PACKAGE' } })).status, 200)
    }
    const state = async (id) => (await get(owner, `/api/plugins/telemetry/DEVICE/${id}/values/timeseries?keys=fw_state,fw_error,current_fw_version`))
    assert.equal((await state('pond-a')).fw_state[0].value, 'QUEUED')
    const seen = new Set()
    await eventually(async () => {
      const s = (await state('pond-a')).fw_state?.[0].value
      if (s) seen.add(s)
      return s === 'UPDATED'
    }, 220)
    assert.deepEqual([...seen], ['QUEUED', 'INITIATED', 'DOWNLOADING', 'DOWNLOADED', 'VERIFIED', 'UPDATING', 'UPDATED'])
    assert.equal((await state('pond-a')).current_fw_version[0].value, '0.6.0')
    const link = (await get(owner, '/api/plugins/telemetry/DEVICE/pond-a/values/attributes/CLIENT_SCOPE?keys=tb_link'))[0].value
    assert.equal(link.fw_version, '0.6.0')
    await eventually(async () => (await state('pond-b')).fw_state?.[0].value === 'FAILED', 100)
    assert.equal((await state('pond-b')).fw_error[0].value, 'rolled_back')
    assert.equal((await get(owner, '/api/device/pond-b')).firmwareId.id, pkgs[0].id.id)
  })

  it('the audit log lists the pond history: label, assignment and shop requests with who did it', async () => {
    const owner = await ownerToken()
    const assetId = await bind(owner)
    await request(owner, assetId, 'protection.set', { pump: { enabled: true, prime_sec: 20, dry_trip_sec: 8, retry_wait_min: 4, retry_backoff: false, max_retries: 2 } })
    const dev = await get(owner, '/api/device/pond-a')
    await post(owner, '/api/device', { ...dev, label: 'บ่อใหม่' })
    const rows = (await get(owner, '/api/audit/logs/entity/ASSET/' + assetId + '?pageSize=50&page=0&startTime=0')).data
    assert.equal(rows[0].actionType, 'ATTRIBUTES_UPDATED')
    assert.equal(rows[0].userName, 'owner@e2e.test')
    assert.equal(rows[0].actionData.attributes[SHOP.request_key].method, 'protection.set')
    const devRows = (await get(owner, '/api/audit/logs/entity/DEVICE/pond-a?pageSize=50&page=0&startTime=0')).data
    assert.deepEqual(devRows.map((r) => r.actionType), ['UPDATED'])
  })
})

describe('plan 3c: bindShop', () => {
  it('leaves a board with one asset, one relation and bench_allow_direct false, and does so only once', async () => {
    await ctl('bindShop', { id: 'pond-a' })
    await ctl('bindShop', { id: 'pond-a' })
    const assets = await (await call('/__mock/assets')).json()
    assert.equal(assets.length, 1)
    assert.equal(assets[0].name, 'shop-pond-a')
    assert.equal(assets[0].attrs.bench_allow_direct, false)
    assert.equal((await (await call('/__mock/relations')).json()).length, 1)
  })
})

describe('plan 3c: dropped dangerous commands and extra customers', () => {
  it('cooling.mode.set is dangerous only when its mode field is a test mode, not when the word is elsewhere in the params', async () => {
    const owner = await ownerToken()
    const send = (params) => call('/api/plugins/rpc/twoway/pond-a', { method: 'POST', jwt: owner, body: { method: 'cooling.mode.set', params } })
    assert.equal((await send({ mode: 'auto', note: 'test_on is not asked for' })).status, 200)
    assert.equal((await send({ mode: 'test' })).status, 408)
    const calls = await (await call('/__mock/calls')).json()
    assert.deepEqual(calls.map((c) => c.dropped === true), [false, true])
  })
  it('addCustomer makes a customer who owns the given boards', async () => {
    const owner = await ownerToken()
    await ctl('addCustomer', { title: 'คุณวิไล', devices: ['pond-b'] })
    const list = (await (await call('/api/customers?pageSize=10&page=0', { jwt: owner })).json()).data
    assert.deepEqual(list.map((c) => c.title).sort(), ['คุณลูกค้าใหม่', 'คุณวิไล', 'คุณสมชาย'].sort())
    const infos = (await (await call('/api/tenant/deviceInfos?pageSize=10&page=0', { jwt: owner })).json()).data
    assert.equal(infos.find((d) => d.name === 'pond-b').customerTitle, 'คุณวิไล')
  })
})

describe('phase 3: /notify endpoints and /__mock/notify', () => {
  const ncall = (path, { method = 'GET', body, jwt } = {}) =>
    fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  it('serves /notify/* and stripped paths per user JWT, supports link/test/unlink, mutes, people, and 503 unavailable', async () => {
    assert.equal((await ncall('/me/notify')).status, 401)
    const custLogin = await login('customer@e2e.test', 'e2e-customer-pass')
    const custJwt = (await custLogin.json()).token
    const ownJwt = await ownerToken()

    const meRes = await ncall('/notify/me/notify', { jwt: custJwt })
    assert.equal(meRes.status, 200)
    const me = await meRes.json()
    assert.equal(me.email, 'customer@e2e.test')
    assert.equal(me.telegram.state, 'none')
    assert.equal(me.onlineEnabled, true)
    assert.equal(me.defaultPondEnabled, true)
    assert.equal(me.channels.email.levels.warning, false)
    assert.deepEqual(me.channelStatus, { email: 'dryrun', webPush: 'pending_https' })

    // Validation rejections
    const badTg = await ncall('/me/notify', {
      method: 'PUT',
      jwt: custJwt,
      body: { channels: { telegram: { levels: { warning: true } } } },
    })
    assert.equal(badTg.status, 400)
    assert.deepEqual(await badTg.json(), { error: 'telegram_critical_only' })

    const badWp = await ncall('/me/notify', {
      method: 'PUT',
      jwt: custJwt,
      body: { channels: { webPush: { enabled: true } } },
    })
    assert.equal(badWp.status, 400)
    assert.deepEqual(await badWp.json(), { error: 'webpush_unavailable' })

    const badQ = await ncall('/me/notify', {
      method: 'PUT',
      jwt: custJwt,
      body: { quiet: { from: '07:00' } },
    })
    assert.equal(badQ.status, 400)
    assert.deepEqual(await badQ.json(), { error: 'invalid_quiet_hours' })

    const saved = await (await ncall('/me/notify', {
      method: 'PUT',
      jwt: custJwt,
      body: {
        channels: { email: { levels: { warning: false, info: true } } },
        quiet: { on: true, from: '23:00', to: '05:00', includeCritical: true },
      },
    })).json()
    assert.deepEqual(saved.channels.email.levels, { critical: true, warning: false, info: true })
    assert.deepEqual(saved.quiet, { on: true, from: '23:00', to: '05:00', includeCritical: true })
    // other user keeps independent state
    assert.equal((await (await ncall('/me/notify', { jwt: ownJwt })).json()).channels.email.levels.info, false)

    // Telegram linking flow: start link -> test fails not_linked -> __mock/notify sets linked -> test ok (and pause metadata) -> delete unlinks
    const link = await (await ncall('/me/telegram/link', { method: 'POST', jwt: custJwt })).json()
    assert.match(link.url, /^https:\/\/t\.me\//)
    assert.deepEqual(await (await ncall('/me/telegram/test', { method: 'POST', jwt: custJwt })).json(), { ok: false, error: 'not_linked' })

    await ctl('notify', { state: 'linked', username: 'somchai_koi' })
    assert.deepEqual(await (await ncall('/me/telegram', { jwt: custJwt })).json(), { state: 'linked', username: 'somchai_koi' })
    assert.deepEqual(await (await ncall('/me/telegram/test', { method: 'POST', jwt: custJwt })).json(), { ok: true })

    await ncall('/me/notify', { method: 'PUT', jwt: custJwt, body: { onlineEnabled: false } })
    assert.deepEqual(await (await ncall('/me/telegram/test', { method: 'POST', jwt: custJwt })).json(), {
      ok: true,
      deliveryPaused: true,
      pauseReason: 'online_off',
    })
    await ncall('/me/notify', { method: 'PUT', jwt: custJwt, body: { onlineEnabled: true } })

    await ctl('notify', { state: 'broken', testError: 'blocked' })
    assert.deepEqual(await (await ncall('/me/telegram/test', { method: 'POST', jwt: custJwt })).json(), { ok: false, error: 'blocked' })

    assert.equal((await ncall('/me/telegram', { method: 'DELETE', jwt: custJwt })).status, 200)
    assert.equal((await (await ncall('/me/telegram', { jwt: custJwt })).json()).state, 'none')

    // Mutes are unlocked for all rule IDs including critical/range
    await ctl('device', {
      id: 'pond-a',
      attributes: {
        alarm_rules: [
          { id: 1, name: 'pH ผิดช่วง', signal: 'water_ph', condition: 'outside', lo: 7, hi: 8.2, severity: 'warning', enabled: true },
          { id: 1000, name: 'ปั๊มหยุด', signal: 'pump_current_a', condition: 'below', threshold: 0.3, severity: 'CRITICAL', enabled: true },
          { id: 1001, name: 'แจ้งเตือนทั่วไป', signal: 'pump_power_w', condition: 'above', threshold: 500, severity: 'WARNING', enabled: true },
        ],
      },
    })
    assert.equal((await ncall('/me/mutes/pond-a/1000', { method: 'PUT', jwt: custJwt })).status, 204)
    assert.equal((await ncall('/me/mutes/pond-a/1000', { method: 'DELETE', jwt: custJwt })).status, 204)
    assert.equal((await ncall('/me/mutes/pond-a/1001', { method: 'PUT', jwt: custJwt })).status, 204)
    assert.deepEqual(await (await ncall('/me/mutes', { jwt: custJwt })).json(), [{ deviceId: 'pond-a', ruleId: 1001 }])
    assert.equal((await ncall('/me/mutes/pond-a/1001', { method: 'DELETE', jwt: custJwt })).status, 204)
    assert.deepEqual(await (await ncall('/me/mutes', { jwt: custJwt })).json(), [])

    // Shop-only per-pond notification overrides
    const overrideBody = {
      enabled: true,
      levels: { critical: true, warning: true, info: false },
      ruleOwners: { system: true, shop: true, range: true, customer: false },
    }
    assert.equal((await ncall('/me/ponds/notify', { jwt: custJwt })).status, 403)
    assert.equal((await ncall('/me/ponds/pond-a/notify', { method: 'PUT', jwt: custJwt, body: overrideBody })).status, 403)
    assert.equal((await ncall('/me/ponds/pond-a/notify', { method: 'DELETE', jwt: custJwt })).status, 403)
    assert.deepEqual(await (await ncall('/me/ponds/notify', { jwt: ownJwt })).json(), [])
    const savedPond = await (await ncall('/me/ponds/pond-a/notify', { method: 'PUT', jwt: ownJwt, body: overrideBody })).json()
    assert.equal(savedPond.deviceId, 'pond-a')
    assert.equal(savedPond.enabled, true)
    assert.deepEqual(await (await ncall('/me/ponds/notify', { jwt: ownJwt })).json(), [savedPond])
    assert.equal((await ncall('/me/ponds/pond-a/notify', { method: 'DELETE', jwt: ownJwt })).status, 204)
    assert.deepEqual(await (await ncall('/me/ponds/notify', { jwt: ownJwt })).json(), [])

    const people = await (await ncall('/ponds/pond-a/people', { jwt: custJwt })).json()
    assert.equal(people.length >= 1, true)
    assert.equal(people[0].name, 'สมชาย')

    await ctl('notify', { unavailable: true })
    assert.equal((await ncall('/me/notify', { jwt: custJwt })).status, 503)
  })
})

describe('phase 5: shop contracts on mock-tb', () => {
  const SHOP = JSON.parse(readFileSync(new URL('../../../thingsboard/rpc_policy.json', import.meta.url), 'utf8')).shop
  const as = async (email, password) => (await (await login(email, password)).json()).token
  const customerToken = () => as('customer@e2e.test', 'e2e-customer-pass')
  const get = async (token, path) => (await call(path, { jwt: token })).json()
  const post = (token, path, body) => call(path, { method: 'POST', jwt: token, body })
  const eventually = async (check, tries = 160) => {
    for (let i = 0; i < tries; i++) {
      const v = await check()
      if (v) return v
      await new Promise((r) => setTimeout(r, 50))
    }
    assert.fail('timed out waiting')
  }

  it('POST /api/alarm merges details.shop_ack without touching acknowledged, and refuses customers', async () => {
    const owner = await ownerToken()
    const cust = await customerToken()
    await ctl('device', {
      id: 'pond-a',
      alarms: [{ id: 'al-shop-1', type: 'rule_2', severity: 'CRITICAL', acknowledged: false, cleared: false, startTs: 1000, details: { name: 'น้ำร้อน' } }],
    })
    const forbidden = await post(cust, '/api/alarm', { id: { id: 'al-shop-1', entityType: 'ALARM' }, details: { shop_ack: { by: 'u1', name: 'x', at: 1 } } })
    assert.equal(forbidden.status, 403)
    const okRes = await post(owner, '/api/alarm', {
      id: { id: 'al-shop-1', entityType: 'ALARM' },
      originator: { id: 'pond-a', entityType: 'DEVICE' },
      acknowledged: false,
      status: 'ACTIVE_UNACK',
      details: { name: 'น้ำร้อน', shop_ack: { by: 'u-owner', name: 'ช่างเอก', at: 5555 } },
    })
    assert.equal(okRes.status, 200)
    const rows = (await get(owner, '/api/alarm/DEVICE/pond-a?searchStatus=ACTIVE&pageSize=10&page=0')).data
    assert.equal(rows[0].acknowledged, false)
    assert.deepEqual(rows[0].details.shop_ack, { by: 'u-owner', name: 'ช่างเอก', at: 5555 })
  })

  it('apply_request supports alarms.rules.set/delete with 1000..64999 IDs alongside 13..999 customer rules', async () => {
    const owner = await ownerToken()
    const asset = await (await post(owner, '/api/asset', { name: `${SHOP.asset_name_prefix}pond-a`, label: 'pond-a' })).json()
    const assetId = asset.id.id
    await post(owner, '/api/relation', { from: { id: assetId, entityType: 'ASSET' }, to: { id: 'pond-a', entityType: 'DEVICE' }, type: SHOP.relation_type, typeGroup: 'COMMON' })

    const sendApply = async (method, params) => {
      const requestId = `r-${Math.random()}`
      await post(owner, `/api/plugins/telemetry/ASSET/${assetId}/attributes/SERVER_SCOPE`, { [SHOP.request_key]: { request_id: requestId, method, params } })
      return eventually(async () => {
        const rows = await get(owner, `/api/plugins/telemetry/ASSET/${assetId}/values/attributes/SERVER_SCOPE?keys=${SHOP.result_key}`)
        const v = rows.find((r) => r.key === SHOP.result_key)?.value
        return v?.request_id === requestId ? v : null
      })
    }

    const rShop = await sendApply('alarms.rules.set', { id: 1000, name: 'กฎร้าน', signal: 'pt100_temp_c', condition: 'above', threshold: 32, severity: 'warning', enabled: true })
    assert.equal(rShop.ok, true)
    assert.equal(rShop.reply.rule.id, 1000)

    const rCust = await (await post(owner, '/api/plugins/rpc/twoway/pond-a', { method: 'alarms.rules.set', params: { name: 'กฎลูกค้า', signal: 'water_ph', condition: 'above', threshold: 8.5, severity: 'warning', enabled: true } })).json()
    assert.equal(rCust.ok, true)
    assert.equal(rCust.rule.id, 13)

    const rDel = await sendApply('alarms.rules.delete', { id: 1000 })
    assert.equal(rDel.ok, true)
    const attrs = await get(owner, '/api/plugins/telemetry/DEVICE/pond-a/values/attributes/CLIENT_SCOPE?keys=alarm_rules')
    assert.equal(attrs[0].value.some((r) => r.id === 1000), false)
    assert.equal(attrs[0].value.some((r) => r.id === 13), true)
  })

  it('writes device tech, customer shop_info, and preserves fishpump_role family', async () => {
    const owner = await ownerToken()
    assert.equal((await post(owner, '/api/plugins/telemetry/DEVICE/pond-a/attributes/SERVER_SCOPE', { tech: { name: 'ช่างบี', phone: 'tel:0893334444' } })).status, 200)
    const devAttrs = await get(owner, '/api/plugins/telemetry/DEVICE/pond-a/values/attributes/SERVER_SCOPE?keys=tech')
    assert.deepEqual(devAttrs[0].value, { name: 'ช่างบี', phone: 'tel:0893334444' })

    const cid = 'e2e00000-0000-4000-8000-000000000002'
    assert.equal((await post(owner, `/api/plugins/telemetry/CUSTOMER/${cid}/attributes/SERVER_SCOPE`, { shop_info: { since: 'ม.ค. 2569', hours: '08:00–17:00', after_hours: '' } })).status, 200)
    const custAttrs = await get(owner, `/api/plugins/telemetry/CUSTOMER/${cid}/values/attributes/SERVER_SCOPE?keys=shop_info`)
    assert.deepEqual(custAttrs[0].value, { since: 'ม.ค. 2569', hours: '08:00–17:00', after_hours: '' })

    const famRes = await post(owner, '/api/user?sendActivationMail=false', {
      email: 'family-member@e2e.test',
      firstName: 'ญาติ',
      authority: 'CUSTOMER_USER',
      customerId: { id: cid, entityType: 'CUSTOMER' },
      additionalInfo: { fishpump_role: 'family' },
    })
    assert.equal(famRes.status, 200)
    const fam = await famRes.json()
    assert.equal(fam.additionalInfo.fishpump_role, 'family')
    const list = (await get(owner, `/api/customer/${cid}/users?pageSize=50&page=0`)).data
    assert.equal(list.find((u) => u.email === 'family-member@e2e.test').additionalInfo.fishpump_role, 'family')
  })

  it('updates and deletes customer, unassigns device, and deletes customer user', async () => {
    const owner = await ownerToken()
    const created = await (await post(owner, '/api/customer', { title: 'คุณใหม่', phone: '0810000000', email: 'n@e2e.test' })).json()
    const cid = created.id.id

    const updatedRes = await post(owner, '/api/customer', {
      id: { id: cid, entityType: 'CUSTOMER' },
      title: 'คุณใหม่ (แก้แล้ว)',
      phone: '0821111111',
      email: 'n2@e2e.test',
    })
    assert.equal(updatedRes.status, 200)
    const updated = await updatedRes.json()
    assert.equal(updated.title, 'คุณใหม่ (แก้แล้ว)')
    assert.equal(updated.phone, '0821111111')

    assert.equal((await post(owner, `/api/customer/${cid}/device/pond-a`, {})).status, 200)
    const unassignRes = await call('/api/customer/device/pond-a', { method: 'DELETE', jwt: owner })
    assert.equal(unassignRes.status, 200)
    const infos = (await get(owner, '/api/tenant/deviceInfos?pageSize=100&page=0')).data
    const pondA = infos.find((d) => d.id.id === 'pond-a')
    assert.equal(pondA.customerTitle, null)

    const delCust = await call(`/api/customer/${cid}`, { method: 'DELETE', jwt: owner })
    assert.equal(delCust.status, 200)
    const custs = (await get(owner, '/api/customers?pageSize=100&page=0')).data
    assert.equal(custs.some((c) => c.id.id === cid), false)
  })
})

describe('simulate mode history freshness', () => {
  const realNow = Date.now

  async function withSimMock(fn) {
    const sim = await startMock({ port: 0, simulate: true })
    const simBase = `http://127.0.0.1:${sim.port}`
    const simCall = (path, { method = 'GET', body, jwt } = {}) =>
      fetch(simBase + path, {
        method,
        headers: { 'content-type': 'application/json', ...(jwt ? { 'x-authorization': `Bearer ${jwt}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    try {
      await fn(simCall)
    } finally {
      Date.now = realNow
      await sim.close()
    }
  }

  it('refreshes stale simulated 24h history after the clock advances 30 hours', async () => {
    await withSimMock(async (simCall) => {
      const futureNow = realNow() + 30 * 3_600_000
      Date.now = () => futureNow
      const jwt = (await (await simCall('/api/auth/login', {
        method: 'POST',
        body: { username: 'customer@e2e.test', password: 'e2e-customer-pass' },
      })).json()).token
      const startTs = futureNow - 24 * 3_600_000
      const agg = await (await simCall(
        `/api/plugins/telemetry/DEVICE/pond-a/values/timeseries?keys=pt100_temp_c&startTs=${startTs}&endTs=${futureNow}&interval=300000&agg=AVG&limit=500`,
        { jwt },
      )).json()
      assert.ok(Array.isArray(agg.pt100_temp_c) && agg.pt100_temp_c.length > 200, `expected >200 5m buckets, got ${agg.pt100_temp_c?.length ?? 0}`)
      assert.ok(agg.pt100_temp_c.at(-1).ts >= futureNow - 10 * 60_000)

      const runs = await (await simCall(
        `/api/plugins/telemetry/DEVICE/pond-a/values/timeseries?keys=relay1_on&startTs=${startTs}&endTs=${futureNow}&limit=500`,
        { jwt },
      )).json()
      assert.ok(Array.isArray(runs.relay1_on) && runs.relay1_on.length > 200, `expected >200 run rows, got ${runs.relay1_on?.length ?? 0}`)
    })
  })

  it('preserves explicit /__mock/history overrides when simulated history refreshes', async () => {
    await withSimMock(async (simCall) => {
      assert.equal((await simCall('/__mock/history', {
        method: 'POST',
        body: { id: 'pond-a', key: 'water_ph', points: null },
      })).status, 200)
      const futureNow = realNow() + 30 * 3_600_000
      Date.now = () => futureNow
      const jwt = (await (await simCall('/api/auth/login', {
        method: 'POST',
        body: { username: 'customer@e2e.test', password: 'e2e-customer-pass' },
      })).json()).token
      const startTs = futureNow - 24 * 3_600_000
      const res = await (await simCall(
        `/api/plugins/telemetry/DEVICE/pond-a/values/timeseries?keys=pt100_temp_c,water_ph&startTs=${startTs}&endTs=${futureNow}&interval=300000&agg=AVG&limit=500`,
        { jwt },
      )).json()
      assert.ok((res.pt100_temp_c?.length ?? 0) > 200)
      assert.equal(res.water_ph, undefined)
    })
  })
})

describe('control ui api', () => {
  it('GET /__mock/state returns live snapshot without mutating notify state', async () => {
    await ctl('push', { id: 'pond-a', active: false, telemetry: { pt100_temp_c: 31.2, dry_run_state: 'locked' } })
    await ctl('device', { id: 'pond-a', ageSec: 120, alarms: [{ type: 'rule_65001', severity: 'CRITICAL' }] })
    await ctl('rpc', { id: 'pond-a', mode: 'timeout' })
    await ctl('notify', { email: 'customer@e2e.test', state: 'linked', username: 'somchai' })
    await ctl('onboarding', { email: 'newcustomer@e2e.test', onboardedAt: null })
    await ctl('scenario', { name: 'slow', ms: 1500 })

    const res = await call('/__mock/state')
    assert.equal(res.status, 200)
    const snap = await res.json()
    assert.equal(snap.scenario.slowMs, 1500)
    assert.equal(snap.scenario.down, false)

    const pondA = snap.devices.find((d) => d.id === 'pond-a')
    assert.ok(pondA)
    assert.equal(pondA.active, false)
    assert.equal(pondA.ageSec, 120)
    assert.equal(pondA.rpcMode, 'timeout')
    assert.equal(pondA.alarms.length, 1)
    assert.equal(pondA.alarms[0].type, 'rule_65001')
    assert.equal(pondA.telemetry.pt100_temp_c, 31.2)
    assert.equal(pondA.telemetry.dry_run_state, 'locked')

    const pondB = snap.devices.find((d) => d.id === 'pond-b')
    assert.ok(pondB)
    assert.equal(pondB.rpcMode, 'ok')

    assert.deepEqual(snap.notify['customer@e2e.test'], { state: 'linked', username: 'somchai' })
    assert.deepEqual(snap.notify['newcustomer@e2e.test'], { state: 'none', username: null })
    assert.equal(typeof snap.onboarding['customer@e2e.test'], 'number')
    assert.equal(snap.onboarding['newcustomer@e2e.test'], null)
  })

  it('POST /__mock/scenario supports toggling http500, html502, and refreshFails off while keeping defaults', async () => {
    const token = await ownerToken()

    await ctl('scenario', { name: 'http500' })
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 500)
    await ctl('scenario', { name: 'http500', on: false })
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 200)

    await ctl('scenario', { name: 'html502' })
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 502)
    await ctl('scenario', { name: 'html502', on: false })
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 200)

    const { refreshToken } = await (await login()).json()
    await ctl('scenario', { name: 'refreshFails', status: 503 })
    assert.equal((await call('/api/auth/token', { method: 'POST', body: { refreshToken } })).status, 503)
    await ctl('scenario', { name: 'refreshFails', status: null })
    assert.equal((await call('/api/auth/token', { method: 'POST', body: { refreshToken } })).status, 200)
  })

  it('GET /__mock redirects to /__mock/ and GET /__mock/ serves Thai control UI HTML', async () => {
    const redir = await fetch(base + '/__mock', { redirect: 'manual' })
    assert.equal(redir.status, 302)
    assert.equal(redir.headers.get('location'), '/__mock/')

    const page = await call('/__mock/')
    assert.equal(page.status, 200)
    assert.match(page.headers.get('content-type') ?? '', /text\/html/i)
    assert.equal(page.headers.get('cache-control'), 'no-store')
    const html = await page.text()
    assert.ok(html.includes('Mock TB Control'))
    assert.ok(html.includes('/__mock/state'))
    assert.ok(html.includes('rule_65001'))
  })

  it('GET /__mock/ stays reachable while scenario is down', async () => {
    await ctl('scenario', { name: 'down' })
    const page = await call('/__mock/')
    assert.equal(page.status, 200)
    const snap = await call('/__mock/state')
    assert.equal(snap.status, 200)
    assert.equal((await snap.json()).scenario.down, true)
  })

  it('seeds separate 1-to-1 customers (สมชาย 2 ponds, คุณลูกค้าใหม่ 0 ponds) and hides Locked from listCustomers', async () => {
    const token = await ownerToken()
    const listRes = await call('/api/customers?pageSize=100&page=0', { jwt: token })
    assert.equal(listRes.status, 200)
    const customers = (await listRes.json()).data
    assert.equal(customers.length, 2)
    assert.deepEqual(customers.map((c) => c.title).sort(), ['คุณลูกค้าใหม่', 'คุณสมชาย'])

    const somchai = customers.find((c) => c.title === 'คุณสมชาย')
    const newCust = customers.find((c) => c.title === 'คุณลูกค้าใหม่')
    assert.ok(somchai && newCust)

    const somchaiUsers = (await (await call(`/api/customer/${somchai.id.id}/users?pageSize=100&page=0`, { jwt: token })).json()).data
    assert.deepEqual(somchaiUsers.map((u) => u.email), ['customer@e2e.test'])

    const newCustUsers = (await (await call(`/api/customer/${newCust.id.id}/users?pageSize=100&page=0`, { jwt: token })).json()).data
    assert.deepEqual(newCustUsers.map((u) => u.email), ['newcustomer@e2e.test'])

    const newCustDevices = (await (await call(`/api/customer/${newCust.id.id}/devices?pageSize=100&page=0&type=fishpump`, { jwt: token })).json()).data
    assert.equal(newCustDevices.length, 0)

    const lockedRes = await login('locked@e2e.test', 'anything')
    assert.equal(lockedRes.status, 401)
    assert.match((await lockedRes.json()).message, /locked/i)
  })

  it('uses appUrl option for activationLinkInfo origin when started from dev:mock', async () => {
    const devMock = await startMock({ port: 0, appUrl: 'http://localhost:5173' })
    const devBase = `http://127.0.0.1:${devMock.port}`
    try {
      const loginRes = await fetch(`${devBase}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'owner@e2e.test', password: 'e2e-owner-pass' }),
      })
      const { token } = await loginRes.json()
      const custRes = await fetch(`${devBase}/api/customer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Authorization': `Bearer ${token}` },
        body: JSON.stringify({ title: 'คุณพอร์ต' }),
      })
      const cust = await custRes.json()
      const userRes = await fetch(`${devBase}/api/user?sendActivationMail=false`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          email: 'port@e2e.test',
          firstName: 'คุณพอร์ต',
          authority: 'CUSTOMER_USER',
          customerId: { id: cust.id.id, entityType: 'CUSTOMER' },
        }),
      })
      const user = await userRes.json()
      const infoRes = await fetch(`${devBase}/api/user/${user.id.id}/activationLinkInfo`, {
        headers: { 'X-Authorization': `Bearer ${token}` },
      })
      const info = await infoRes.json()
      assert.equal(new URL(info.value).origin, 'http://localhost:5173')
    } finally {
      await devMock.close()
    }
  })

  it('impersonates activated customer via GET /api/user/:id/token and enforces admin, existence, and activation checks', async () => {
    const ownerJwt = await ownerToken()
    const custLogin = await login('customer@e2e.test', 'e2e-customer-pass')
    assert.equal(custLogin.status, 200)
    const { token: custJwt } = await custLogin.json()
    const custMe = await (await call('/api/auth/user', { jwt: custJwt })).json()
    const custId = custMe.id.id

    // owner can mint token pair for activated customer
    const ok = await call(`/api/user/${custId}/token`, { jwt: ownerJwt })
    assert.equal(ok.status, 200)
    const pair = await ok.json()
    assert.ok(pair.token && pair.refreshToken)
    const asCust = await (await call('/api/auth/user', { jwt: pair.token })).json()
    assert.equal(asCust.id.id, custId)

    // customer gets 403
    assert.equal((await call(`/api/user/${custId}/token`, { jwt: custJwt })).status, 403)

    // unknown user gets 404
    assert.equal((await call('/api/user/no-such-user/token', { jwt: ownerJwt })).status, 404)

    // unactivated user gets 400
    const createdCust = await (await call('/api/customer', { method: 'POST', jwt: ownerJwt, body: { title: 'รอลิงก์' } })).json()
    const pendingUser = await (
      await call('/api/user?sendActivationMail=false', {
        method: 'POST',
        jwt: ownerJwt,
        body: {
          email: 'pending-imp@e2e.test',
          firstName: 'รอลิงก์',
          authority: 'CUSTOMER_USER',
          customerId: { id: createdCust.id.id, entityType: 'CUSTOMER' },
        },
      })
    ).json()
    assert.equal((await call(`/api/user/${pendingUser.id.id}/token`, { jwt: ownerJwt })).status, 400)
  })
})
