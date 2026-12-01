import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { WebSocket } from 'ws'
import { startMock } from './server.mjs'

let mock, base

const call = (path, { method = 'GET', body, jwt } = {}) =>
  fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(jwt ? { 'x-authorization': `Bearer ${jwt}` } : {}) },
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
    assert.deepEqual(await (await call('/api/user/settings', { jwt: owner })).json(), {})
    await call('/api/user/settings', { method: 'PUT', jwt: owner, body: { fishpump: { theme: 'dark' } } })
    await call('/api/user/settings', { method: 'PUT', jwt: owner, body: { other: 1 } })
    assert.deepEqual(await (await call('/api/user/settings', { jwt: owner })).json(), { fishpump: { theme: 'dark' }, other: 1 })
    assert.deepEqual(await (await call('/api/user/settings', { jwt: cust })).json(), {})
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

  it('alarms.rules.set gives a new rule an id and replaces a rule that has one', async () => {
    const token = await ownerToken()
    const made = await rpc(token, 'alarms.rules.set', { name: 'x', signal: 'water_ph', condition: 'outside', lo: 7, hi: 8 })
    assert.equal(made.ok, true)
    assert.equal(made.rule.id, 3) // the two default rules are 1 and 2
    const again = await rpc(token, 'alarms.rules.set', { id: 1, name: 'y', signal: 'water_ph', condition: 'outside', lo: 6.5, hi: 8 })
    assert.equal(again.rule.id, 1)
    const rules = (await attrs(token)).alarm_rules
    assert.equal(rules.length, 3)
    assert.equal(rules.find((r) => r.id === 1).lo, 6.5)
    assert.equal((await rpc(token, 'alarms.rules.set', { id: 99, signal: 's', condition: 'outside' })).error, 'not_found')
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
