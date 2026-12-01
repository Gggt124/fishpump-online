// A mock ThingsBoard for real-browser tests. It answers exactly what src/tb/*.ts
// sends and reads (REST under /api, WebSocket at /api/ws) and has a control API
// under /__mock/ so a test can make every pass and fail path happen on demand.
// Plain ESM, node: built-ins and `ws` only. Never talks to a real ThingsBoard.
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { WebSocketServer } from 'ws'

const accounts = JSON.parse(readFileSync(new URL('./accounts.json', import.meta.url), 'utf8'))

const NULL_ID = '13814000-1dd2-11b2-8080-808080808080'
const TENANT_ID = 'e2e00000-0000-4000-8000-000000000001'
const CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000002'
const DEFAULT_JWT_TTL_SEC = 900

const USERS = [
  {
    email: accounts.owner.email, password: accounts.owner.password, id: 'e2e00000-0000-4000-8000-0000000000a1',
    authority: 'TENANT_ADMIN', customerId: null, firstName: 'Owner', role: 'owner',
  },
  {
    email: accounts.customer.email, password: accounts.customer.password, id: 'e2e00000-0000-4000-8000-0000000000a2',
    authority: 'CUSTOMER_USER', customerId: CUSTOMER_ID, firstName: 'สมชาย', role: null,
  },
  {
    email: accounts.locked.email, password: null, id: 'e2e00000-0000-4000-8000-0000000000a3',
    authority: 'CUSTOMER_USER', customerId: CUSTOMER_ID, firstName: 'Locked', role: null, locked: true,
  },
]

const GOOD_ACTIVATE_TOKEN = 'good-activate-token'
const GOOD_RESET_TOKEN = 'good-reset-token'

// Healthy board data, the same keys src/test/snapshots.ts uses (plus the few the screens read).
const HEALTHY = {
  pt100_temp_c: 26.4, pt100_fault: false, water_temp_c: 25.9, water_ph: 7.6,
  relay1_on: true, pump_is_running: true, pump_phase: 'ON', pump_countdown_sec: 760, pump_resume_sec: 0, pump_cycle_sec: 1800, pump_active_set: 1,
  float_high: false,
  dry_run_state: 'monitor', dry_run_trips: 0, dry_run_max_retries: 3, flow_on: true,
  cooling_mode_name: 'auto', cooling_on: true, cooling_fault_code: 'none', cooling_sensor_state: 'ok', cooling_duty_pct: 60,
  wash_running: false, wash_phase: 'OFF', wash_countdown_sec: 6300, pump_power_w: 180, chiller_power_w: 620,
}
const RULES = [
  { id: 1, name: 'pH ผิดช่วง', signal: 'water_ph', condition: 'outside', lo: 7.0, hi: 8.2, enabled: true },
  { id: 2, name: 'น้ำร้อน', signal: 'pt100_temp_c', condition: 'outside', lo: 24, hi: 28, enabled: true },
]
const CFG_PROTECTION = {
  config_source: 'stored',
  limits: { prime_sec: [5, 120], dry_trip_sec: [3, 30], retry_wait_min: [1, 60], max_retries: [0, 5] },
  pump: { enabled: true, prime_sec: 15, dry_trip_sec: 10, retry_wait_min: 5, retry_backoff: true, max_retries: 3 },
}

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v)
}

function entries(obj) {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, { value: structuredClone(v), ts: null }]))
}

function makeDevice(id, label) {
  return {
    id, name: id, label, type: 'fishpump', customerId: CUSTOMER_ID, active: true, ageSec: 0,
    telemetry: entries(HEALTHY),
    client: entries({ alarm_rules: RULES, contract_version: 2, cfg_protection: CFG_PROTECTION }),
    alarms: [],
    history: {}, // key -> [[ts, value], ...] for the aggregated queries, set through /__mock/history
    createdTime: 1_760_000_000_000,
  }
}

function freshState() {
  return {
    devices: new Map([
      ['pond-a', makeDevice('pond-a', 'บ่อหน้าบ้าน')],
      ['pond-b', makeDevice('pond-b', 'บ่อหลังบ้าน')],
    ]),
    scenario: { down: false, slowMs: 0, http500: false, html502: false, jwtTtlSec: DEFAULT_JWT_TTL_SEC, refreshFails: null },
    rpcModes: new Map(),
    effects: new Map(),
    calls: [],
    logins: [],
    jwts: new Map(), // jwt -> { email, exp (s) }
    refreshes: new Map(), // refresh token -> email
    shop: { shop_name: 'ร้านปลาคราฟ', shop_phone: '0812345678' },
    userSettings: new Map(), // email -> the settings object ThingsBoard keeps per user
    passwords: new Map(), // email -> a password set by changePassword (a reset forgets it)
    acks: [], // alarms acknowledged over REST, as { alarmId, email }
    wifiScan: [
      { ssid: 'Koi-Shed-2G', rssi: -52, auth: 'WPA2', channel: 6, connected: false },
      { ssid: 'Neighbour-Net', rssi: -78, auth: 'WPA2', channel: 11, connected: false },
    ],
    wifiOutcome: { mode: 'joined', delayMs: 5000 },
  }
}

const b64url = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url')
const fmt = (v) => (typeof v === 'string' ? v : v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v))

export async function startMock({ port = 18080, host = '127.0.0.1' } = {}) {
  let state = freshState()
  const sockets = new Set() // { ws, user, subs: Map<cmdId, sub> }
  const hung = new Set() // responses that never answer (rpc hang)
  let alarmSeq = 0
  const wifiBusy = new Set() // devices with a staged Wi-Fi change
  const timers = new Set() // simulated board restarts, dropped on reset and close

  const now = () => Date.now()
  const tsOf = (e, dev) => e.ts ?? now() - dev.ageSec * 1000

  // ---- helpers -----------------------------------------------------------
  const send = (res, status, body, type = 'application/json') => {
    if (res.writableEnded || res.destroyed) return
    const payload = body === undefined ? '' : type === 'application/json' ? JSON.stringify(body) : body
    res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'content-length': Buffer.byteLength(payload) })
    res.end(payload)
  }
  const tbError = (res, status, message, errorCode = 10) =>
    send(res, status, { status, message, errorCode, timestamp: now() })

  const readJson = (req) =>
    new Promise((resolve) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        if (!text) return resolve({})
        try {
          resolve(JSON.parse(text))
        } catch {
          resolve(null)
        }
      })
      req.on('error', () => resolve(null))
    })

  const userByEmail = (email) => USERS.find((u) => u.email === email)
  const passwordOf = (u) => state.passwords.get(u.email) ?? u.password

  const issue = (user) => {
    const iat = Math.floor(now() / 1000)
    const exp = iat + state.scenario.jwtTtlSec
    const token = `${b64url({ alg: 'HS512' })}.${b64url({ sub: user.email, scopes: [user.authority], userId: user.id, iat, exp })}.${randomBytes(24).toString('base64url')}`
    const refreshToken = randomBytes(32).toString('base64url')
    state.jwts.set(token, { email: user.email, exp })
    state.refreshes.set(refreshToken, user.email)
    return { token, refreshToken }
  }

  /** the user behind a JWT, or null (expired or unknown) */
  const userForJwt = (jwt) => {
    const rec = jwt && state.jwts.get(jwt)
    if (!rec) return null
    if (rec.exp * 1000 <= now()) return null
    return userByEmail(rec.email) ?? null
  }

  const bearer = (req) => {
    const h = req.headers['x-authorization']
    return typeof h === 'string' && h.startsWith('Bearer ') ? h.slice(7) : null
  }

  const authed = (req, res) => {
    const jwt = bearer(req)
    const user = userForJwt(jwt)
    if (user) return user
    const expired = jwt && state.jwts.has(jwt)
    send(res, 401, {
      status: 401, message: expired ? 'Token has expired' : 'Authentication failed', errorCode: expired ? 11 : 10, timestamp: now(),
    })
    return null
  }

  const userJson = (u) => ({
    id: { entityType: 'USER', id: u.id },
    createdTime: 1_760_000_000_000,
    tenantId: { entityType: 'TENANT', id: TENANT_ID },
    customerId: { entityType: 'CUSTOMER', id: u.customerId ?? NULL_ID },
    email: u.email,
    authority: u.authority,
    firstName: u.firstName,
    lastName: null,
    name: u.email,
    additionalInfo: u.role ? { fishpump_role: u.role } : {},
  })

  const deviceJson = (d) => ({
    id: { entityType: 'DEVICE', id: d.id },
    createdTime: d.createdTime,
    tenantId: { entityType: 'TENANT', id: TENANT_ID },
    customerId: { entityType: 'CUSTOMER', id: d.customerId ?? NULL_ID },
    name: d.name, type: d.type, label: d.label,
  })

  const canSee = (user, dev) => user.authority === 'TENANT_ADMIN' || dev.customerId === user.customerId

  const page = (list, q) => {
    const size = Math.max(1, Number(q.get('pageSize')) || 10)
    const p = Math.max(0, Number(q.get('page')) || 0)
    const data = list.slice(p * size, (p + 1) * size)
    return { data, totalPages: Math.ceil(list.length / size), totalElements: list.length, hasNext: (p + 1) * size < list.length }
  }

  const alarmJson = (dev, a) => ({
    id: { entityType: 'ALARM', id: a.id },
    createdTime: a.startTs,
    tenantId: { entityType: 'TENANT', id: TENANT_ID },
    originator: { entityType: 'DEVICE', id: dev.id },
    type: a.type, severity: a.severity, acknowledged: a.acknowledged, cleared: a.cleared,
    startTs: a.startTs, endTs: a.startTs, ackTs: 0, clearTs: a.clearTs ?? 0,
    status: a.cleared ? (a.acknowledged ? 'CLEARED_ACK' : 'CLEARED_UNACK') : a.acknowledged ? 'ACTIVE_ACK' : 'ACTIVE_UNACK',
    details: a.details ?? null,
  })

  const normalizeAlarm = (a) => ({
    id: a.id ?? `alarm-${++alarmSeq}`,
    type: a.type ?? 'rule_1',
    severity: a.severity ?? 'MAJOR',
    acknowledged: a.acknowledged === true,
    cleared: a.cleared === true,
    clearTs: typeof a.clearTs === 'number' ? a.clearTs : null,
    startTs: a.startTs ?? now(),
    details: a.details ?? null,
  })

  // ---- timeseries / attributes -------------------------------------------
  const latestRows = (dev, keys) => {
    const out = {}
    for (const [k, e] of Object.entries(dev.telemetry)) {
      if (keys && !keys.includes(k)) continue
      out[k] = [{ ts: tsOf(e, dev), value: fmt(e.value) }]
    }
    return out
  }

  const historyRows = (dev, key, startTs, endTs, limit, desc) => {
    const e = dev.telemetry[key]
    if (!e) return []
    const to = Math.min(endTs, tsOf(e, dev))
    if (to < startTs) return []
    const numeric = typeof e.value === 'number'
    const n = to === startTs ? 1 : 48
    const rows = []
    for (let i = 0; i < n; i++) {
      const ts = Math.round(startTs + ((to - startTs) * i) / Math.max(1, n - 1))
      let value = e.value
      if (numeric && i < n - 1) value = Math.round((e.value + Math.sin(i / 3) * (Math.abs(e.value) * 0.02 + 0.1)) * 100) / 100
      rows.push({ ts, value: fmt(value) })
    }
    if (desc) rows.reverse()
    return rows.slice(0, limit)
  }

  /** ThingsBoard's aggregation: one row per bucket that holds points, stamped mid-bucket; empty buckets are left out */
  const aggRows = (dev, key, startTs, endTs, interval, agg, limit) => {
    const buckets = new Map()
    for (const [ts, value] of dev.history[key] ?? []) {
      if (ts < startTs || ts >= endTs || !isNum(Number(value))) continue
      const i = Math.floor((ts - startTs) / interval)
      if (!buckets.has(i)) buckets.set(i, [])
      buckets.get(i).push(Number(value))
    }
    const pick = (vs) => (agg === 'MIN' ? Math.min(...vs) : agg === 'MAX' ? Math.max(...vs) : vs.reduce((a, b) => a + b, 0) / vs.length)
    return [...buckets].sort((a, b) => a[0] - b[0]).slice(0, limit)
      .map(([i, vs]) => ({ ts: startTs + i * interval + Math.floor(interval / 2), value: fmt(pick(vs)) }))
  }

  const attrRows = (dev, scope, keys) => {
    const rows = []
    if (scope === 'CLIENT_SCOPE') {
      for (const [k, e] of Object.entries(dev.client)) {
        if (keys && !keys.includes(k)) continue
        rows.push({ key: k, value: e.value, lastUpdateTs: tsOf(e, dev) })
      }
    } else if (scope === 'SERVER_SCOPE') {
      if (!keys || keys.includes('active')) rows.push({ key: 'active', value: dev.active, lastUpdateTs: now() - dev.ageSec * 1000 })
    }
    return rows
  }

  // ---- websocket ---------------------------------------------------------
  const frame = (subscriptionId, data) =>
    JSON.stringify({ subscriptionId, errorCode: 0, errorMsg: null, data })

  const wsRows = (dev, sub) => {
    const data = {}
    if (sub.kind === 'TIMESERIES') {
      for (const [k, rows] of Object.entries(latestRows(dev, sub.keys))) data[k] = [[rows[0].ts, rows[0].value]]
    } else {
      for (const r of attrRows(dev, sub.scope, sub.keys)) data[r.key] = [[r.lastUpdateTs, fmt(r.value)]]
    }
    return data
  }

  const handleWsMessage = (client, text) => {
    let msg
    try {
      msg = JSON.parse(text)
    } catch {
      return
    }
    if (msg.authCmd) {
      const user = userForJwt(msg.authCmd.token)
      if (!user) {
        client.ws.send(JSON.stringify({ subscriptionId: msg.authCmd.cmdId ?? 0, errorCode: 401, errorMsg: 'Authentication failed', data: null }))
        client.ws.close()
        return
      }
      client.user = user
    }
    if (!client.user || !Array.isArray(msg.cmds)) return
    for (const cmd of msg.cmds) {
      if (cmd.unsubscribe) {
        client.subs.delete(cmd.cmdId)
        continue
      }
      const dev = state.devices.get(cmd.entityId)
      if (!dev || !canSee(client.user, dev)) {
        client.ws.send(JSON.stringify({ subscriptionId: cmd.cmdId, errorCode: 403, errorMsg: 'Forbidden', data: null }))
        continue
      }
      const kind = cmd.type === 'TIMESERIES' ? 'TIMESERIES' : cmd.type === 'ATTRIBUTES' ? 'ATTRIBUTES' : null
      if (!kind) continue
      const keys = typeof cmd.keys === 'string' && cmd.keys ? cmd.keys.split(',') : null
      const sub = { deviceId: dev.id, kind, scope: cmd.scope, keys }
      client.subs.set(cmd.cmdId, sub)
      client.ws.send(frame(cmd.cmdId, wsRows(dev, sub)))
    }
  }

  /** tell every subscriber of a device about changed values */
  const pushToSubscribers = (dev, bucket, values) => {
    for (const client of sockets) {
      for (const [cmdId, sub] of client.subs) {
        if (sub.deviceId !== dev.id) continue
        const wanted =
          bucket === 'telemetry' ? sub.kind === 'TIMESERIES'
            : bucket === 'client' ? sub.kind === 'ATTRIBUTES' && sub.scope === 'CLIENT_SCOPE'
              : sub.kind === 'ATTRIBUTES' && sub.scope === 'SERVER_SCOPE'
        if (!wanted) continue
        const data = {}
        for (const [k, v] of Object.entries(values)) {
          if (sub.keys && !sub.keys.includes(k)) continue
          data[k] = [[v.ts, fmt(v.value)]]
        }
        if (Object.keys(data).length && client.ws.readyState === 1) client.ws.send(frame(cmdId, data))
      }
    }
  }

  /** merge telemetry (null deletes a key) and tell subscribers; values are stamped now */
  const applyPush = (dev, { telemetry, attributes, active }) => {
    const ts = now()
    if (telemetry) {
      const sent = {}
      for (const [k, v] of Object.entries(telemetry)) {
        if (v === null) delete dev.telemetry[k]
        else {
          dev.telemetry[k] = { value: v, ts }
          sent[k] = { value: v, ts }
        }
      }
      pushToSubscribers(dev, 'telemetry', sent)
    }
    if (attributes) {
      const sent = {}
      for (const [k, v] of Object.entries(attributes)) {
        if (v === null) delete dev.client[k]
        else {
          dev.client[k] = { value: v, ts }
          sent[k] = { value: v, ts }
        }
      }
      pushToSubscribers(dev, 'client', sent)
    }
    if (typeof active === 'boolean') {
      dev.active = active
      pushToSubscribers(dev, 'server', { active: { value: active, ts } })
    }
  }

  const closeAllSockets = () => {
    for (const c of sockets) c.ws.terminate()
    sockets.clear()
  }
  const dropTimers = () => {
    for (const t of timers) clearTimeout(t)
    timers.clear()
  }
  const dropHung = () => {
    for (const r of hung) r.destroy()
    hung.clear()
  }

  // ---- control api -------------------------------------------------------
  const control = async (req, res, path) => {
    if (req.method === 'GET' && path === '/__mock/health') return send(res, 200, { ok: true })
    if (req.method === 'GET' && path === '/__mock/calls') return send(res, 200, state.calls)
    if (req.method === 'GET' && path === '/__mock/acks') return send(res, 200, state.acks)
    if (req.method === 'GET' && path === '/__mock/logins') return send(res, 200, state.logins)
    if (req.method !== 'POST') return send(res, 404, { message: 'no such control call' })
    const body = await readJson(req)
    if (body === null) return send(res, 400, { message: 'bad json' })

    if (path === '/__mock/reset') {
      closeAllSockets()
      dropHung()
      dropTimers()
      wifiBusy.clear()
      state = freshState()
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/scenario') {
      const s = state.scenario
      switch (body.name) {
        case 'down':
          s.down = true
          closeAllSockets()
          break
        case 'slow':
          if (!isNum(body.ms)) return send(res, 400, { message: 'slow needs a number ms' })
          s.slowMs = body.ms
          break
        case 'up': s.down = false; break
        case 'http500': s.http500 = true; break
        case 'html502': s.html502 = true; break
        case 'jwtTtl':
          if (!isNum(body.sec)) return send(res, 400, { message: 'jwtTtl needs a number sec' })
          s.jwtTtlSec = body.sec
          break
        case 'refreshFails': s.refreshFails = Number(body.status) || 500; break
        default: return send(res, 400, { message: `unknown scenario ${body.name}` })
      }
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/customer') {
      for (const k of ['shop_name', 'shop_phone']) {
        if (k in body) {
          if (body[k] === null) delete state.shop[k]
          else state.shop[k] = body[k]
        }
      }
      return send(res, 200, { ok: true })
    }

    if (path === '/__mock/wifiScan') {
      if (!Array.isArray(body.networks)) return send(res, 400, { message: 'wifiScan needs networks' })
      state.wifiScan = body.networks
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/wifiOutcome') {
      if (body.mode !== 'joined' && body.mode !== 'rollback') return send(res, 400, { message: 'wifiOutcome mode is joined or rollback' })
      state.wifiOutcome = { mode: body.mode, delayMs: isNum(body.delayMs) ? body.delayMs : 5000 }
      return send(res, 200, { ok: true })
    }

    const dev = state.devices.get(body.id)
    if (!dev) return send(res, 404, { message: `no device ${body.id}` })

    if (path === '/__mock/device') {
      if (body.telemetry) {
        for (const [k, v] of Object.entries(body.telemetry)) {
          if (v === null) delete dev.telemetry[k]
          else dev.telemetry[k] = { value: v, ts: null }
        }
      }
      if (body.attributes) {
        for (const [k, v] of Object.entries(body.attributes)) {
          if (v === null) delete dev.client[k]
          else dev.client[k] = { value: v, ts: null }
        }
      }
      if (typeof body.active === 'boolean') dev.active = body.active
      if (Array.isArray(body.alarms)) dev.alarms = body.alarms.map(normalizeAlarm)
      if (typeof body.ageSec === 'number') {
        dev.ageSec = body.ageSec
        for (const e of [...Object.values(dev.telemetry), ...Object.values(dev.client)]) e.ts = null
      }
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/history') {
      if (typeof body.key !== 'string') return send(res, 400, { message: 'history needs a key' })
      if (body.points === null) delete dev.history[body.key]
      else if (Array.isArray(body.points)) dev.history[body.key] = body.points
      else return send(res, 400, { message: 'history needs points: [[ts, value], ...] or null' })
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/push') {
      applyPush(dev, body)
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/rpc') {
      const m = body.mode
      const known = ['ok', 'offline', 'timeout', 'hang', 'error']
      if (!known.includes(m) && !(m && typeof m === 'object' && typeof m.status === 'number')) {
        return send(res, 400, { message: `unknown rpc mode ${JSON.stringify(m)}` })
      }
      state.rpcModes.set(dev.id, m)
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/rpcEffect') {
      state.effects.set(`${dev.id}|${body.method}`, body.telemetry ?? {})
      return send(res, 200, { ok: true })
    }
    return send(res, 404, { message: 'no such control call' })
  }

  // ---- board methods that change an attribute ------------------------------
  // Each answers the way the firmware does (docs/firmware/device-api.md) and updates the attribute the board would report.
  const fail = (error, message) => ({ status: 200, body: message ? { ok: false, error, message } : { ok: false, error } })
  const okBody = (body) => ({ status: 200, body: { ok: true, ...body } })
  const attrValue = (dev, key) => dev.client[key]?.value

  const PUMP_REQUIRED = ['water_set1_on', 'water_set1_off', 'water_set2_on', 'water_set2_off', 'water_set1_start_phase', 'water_set2_start_phase', 'water_auto_start']

  const boardMethods = {
    'pump.config.set': (dev, p) => {
      const cur = attrValue(dev, 'cfg_pump')
      if (!cur || typeof cur !== 'object') return fail('unavailable')
      if (JSON.stringify(p).length > 511) return fail('invalid_body') // the board refuses more than 511 bytes before reading a field
      for (const k of ['relay1_polarity', 'relay_polarity', 'relay2_polarity']) {
        if (k in p && cur[k] !== undefined && p[k] !== cur[k]) return fail('read_only_field', k)
      }
      for (const k of PUMP_REQUIRED) if (!(k in p)) return fail('missing_or_invalid_field', k)
      for (const k of ['water_set1_on', 'water_set1_off', 'water_set2_on', 'water_set2_off', 'wash_on', 'wash_off']) {
        if (k in p && !(isNum(p[k]) && p[k] >= 5 && p[k] <= 86400)) return fail('duration_out_of_range', k)
      }
      const next = { ...cur, ...p }
      applyPush(dev, { attributes: { cfg_pump: next } })
      return okBody({ ...next, status: { settings_status: 'stored' } })
    },
    'alarms.rules.set': (dev, p) => {
      const cur = attrValue(dev, 'alarm_rules')
      const rules = Array.isArray(cur) ? [...cur] : []
      if (typeof p.signal !== 'string' || typeof p.condition !== 'string') return fail('missing_field', 'signal')
      let rule
      if (p.id === undefined) {
        rule = { ...p, id: rules.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1 }
        rules.push(rule)
      } else {
        const i = rules.findIndex((r) => r.id === p.id)
        if (i < 0) return fail('not_found')
        rule = { ...p }
        rules[i] = rule
      }
      applyPush(dev, { attributes: { alarm_rules: rules } })
      return okBody({ rule })
    },
    'alarms.ack': (_dev, p) => (p.all === true || Number.isInteger(p.id) ? okBody({ acked: 1 }) : fail('missing_field', 'id')),
    'wifi.scan': () => okBody({ networks: structuredClone(state.wifiScan) }),
    'wifi.profiles.forget': (dev, p) => {
      const cur = attrValue(dev, 'wifi')
      if (!cur || typeof p.ssid !== 'string' || !p.ssid) return fail('missing_ssid')
      if (cur.ssid === p.ssid) return fail('in_use')
      applyPush(dev, { attributes: { wifi: { ...cur, profiles: (cur.profiles ?? []).filter((x) => x.ssid !== p.ssid) } } })
      return okBody({})
    },
    'wifi.connect': (dev, p) => {
      const cur = attrValue(dev, 'wifi')
      if (!cur || typeof p.ssid !== 'string' || !p.ssid) return fail('missing_ssid')
      if ('ip' in p) return { status: 403, body: { ok: false, error: 'local_only', message: 'Static IP needs the local web app' } }
      if (wifiBusy.has(dev.id)) return { status: 409, body: { ok: false, error: 'staging_active' } }
      // staged, then the board restarts: it is silent for a while, then reports the network it ended up on
      const { mode, delayMs } = state.wifiOutcome
      wifiBusy.add(dev.id)
      const later = (ms, fn) => {
        const t = setTimeout(() => {
          timers.delete(t)
          fn()
        }, ms)
        timers.add(t)
      }
      later(50, () => applyPush(dev, { active: false }))
      later(50 + delayMs, () => {
        wifiBusy.delete(dev.id)
        const old = attrValue(dev, 'wifi') ?? cur
        if (mode === 'joined') {
          const known = (old.profiles ?? []).some((x) => x.ssid === p.ssid)
          const profiles = [...(old.profiles ?? []), ...(known ? [] : [{ ssid: p.ssid, connected: false }])]
            .map((x) => ({ ...x, connected: x.ssid === p.ssid }))
          applyPush(dev, { attributes: { wifi: { ...old, ssid: p.ssid, ip: '192.168.1.77', profiles } } })
        } else {
          applyPush(dev, { attributes: { wifi: { ...old } } }) // the board came back on the old network
        }
        applyPush(dev, { active: true })
      })
      return okBody({ staged: true })
    },
  }

  // ---- thingsboard api ---------------------------------------------------
  const tokenPairFor = (res, user) => send(res, 200, issue(user))

  const api = async (req, res, url) => {
    const path = url.pathname
    const q = url.searchParams
    const m = req.method

    // no login needed
    if (m === 'POST' && path === '/api/auth/login') {
      const b = await readJson(req)
      const username = typeof b?.username === 'string' ? b.username : ''
      const user = userByEmail(username)
      if (user?.locked) {
        state.logins.push({ username, ok: false })
        return tbError(res, 401, 'User account is locked due to security policy', 10)
      }
      const ok = !!user && passwordOf(user) === b?.password
      state.logins.push({ username, ok })
      if (!ok) return tbError(res, 401, 'Invalid username or password', 10)
      return tokenPairFor(res, user)
    }
    if (m === 'POST' && path === '/api/auth/token') {
      const b = await readJson(req)
      if (state.scenario.refreshFails) return tbError(res, state.scenario.refreshFails, 'refresh refused by the mock')
      const email = typeof b?.refreshToken === 'string' ? state.refreshes.get(b.refreshToken) : null
      const user = email ? userByEmail(email) : null
      if (!user) return tbError(res, 401, 'Invalid refresh token', 10)
      state.refreshes.delete(b.refreshToken)
      return tokenPairFor(res, user)
    }
    if (m === 'GET' && path === '/api/noauth/userPasswordPolicy') {
      return send(res, 200, {
        minimumLength: 6, maximumLength: 72, minimumUppercaseLetters: 0, minimumLowercaseLetters: 0,
        minimumDigits: 0, minimumSpecialCharacters: 0, allowWhitespaces: true, forceUserToResetPasswordIfNotValid: false,
      })
    }
    if (m === 'POST' && path === '/api/noauth/resetPasswordByEmail') {
      await readJson(req)
      return send(res, 200)
    }
    if (m === 'POST' && (path === '/api/noauth/activate' || path === '/api/noauth/resetPassword')) {
      const b = await readJson(req)
      const token = path.endsWith('activate') ? b?.activateToken : b?.resetToken
      const good = path.endsWith('activate') ? GOOD_ACTIVATE_TOKEN : GOOD_RESET_TOKEN
      if (token !== good) return tbError(res, 400, 'The link is invalid or has expired', 10)
      if (typeof b?.password !== 'string' || b.password.length < 6) return tbError(res, 400, 'Password must be at least 6 characters long', 45)
      return tokenPairFor(res, userByEmail(accounts.customer.email))
    }

    // login needed from here on
    const user = authed(req, res)
    if (!user) return

    if (m === 'GET' && path === '/api/auth/user') return send(res, 200, userJson(user))
    if (m === 'POST' && path === '/api/auth/logout') {
      state.jwts.delete(bearer(req))
      return send(res, 200)
    }

    if (m === 'POST' && path === '/api/auth/changePassword') {
      const b = await readJson(req)
      if (passwordOf(user) !== b?.currentPassword) return tbError(res, 400, "Current password doesn't match!", 31)
      if (typeof b?.newPassword !== 'string' || b.newPassword.length < 6) return tbError(res, 400, 'Password must be at least 6 characters long', 45)
      state.passwords.set(user.email, b.newPassword)
      return tokenPairFor(res, user)
    }
    if (path === '/api/user/settings' && (m === 'GET' || m === 'PUT')) {
      if (m === 'GET') return send(res, 200, state.userSettings.get(user.email) ?? {})
      const b = await readJson(req)
      if (!b || typeof b !== 'object' || Array.isArray(b)) return tbError(res, 400, 'Invalid request body', 31)
      const merged = { ...(state.userSettings.get(user.email) ?? {}), ...b }
      state.userSettings.set(user.email, merged)
      return send(res, 200, merged)
    }
    const ack = /^\/api\/alarm\/([^/]+)\/ack$/.exec(path)
    if (m === 'POST' && ack) {
      for (const d of state.devices.values()) {
        const a = d.alarms.find((x) => x.id === ack[1])
        if (!a) continue
        if (!canSee(user, d)) return tbError(res, 403, "You don't have permission to perform this operation!", 20)
        a.acknowledged = true
        state.acks.push({ alarmId: a.id, email: user.email })
        return send(res, 200, alarmJson(d, a))
      }
      return tbError(res, 404, "Alarm with requested id wasn't found!", 31)
    }

    if (m === 'GET' && path === '/api/tenant/devices') {
      if (user.authority !== 'TENANT_ADMIN') return tbError(res, 403, 'You don\'t have permission to perform this operation!', 20)
      const type = q.get('type')
      return send(res, 200, page([...state.devices.values()].filter((d) => !type || d.type === type).map(deviceJson), q))
    }
    let g = /^\/api\/customer\/([^/]+)\/devices$/.exec(path)
    if (m === 'GET' && g) {
      if (user.authority !== 'TENANT_ADMIN' && user.customerId !== g[1]) return tbError(res, 403, 'You don\'t have permission to perform this operation!', 20)
      const type = q.get('type')
      return send(res, 200, page([...state.devices.values()].filter((d) => d.customerId === g[1] && (!type || d.type === type)).map(deviceJson), q))
    }

    g = /^\/api\/plugins\/telemetry\/CUSTOMER\/([^/]+)\/values\/attributes\/SERVER_SCOPE$/.exec(path)
    if (m === 'GET' && g) {
      if (user.authority !== 'TENANT_ADMIN' && user.customerId !== g[1]) return tbError(res, 403, 'You don\'t have permission to perform this operation!', 20)
      const keys = q.get('keys')?.split(',')
      const rows = Object.entries(state.shop)
        .filter(([k]) => !keys || keys.includes(k))
        .map(([key, value]) => ({ key, value, lastUpdateTs: 1_760_000_000_000 }))
      return send(res, 200, rows)
    }

    // device endpoints
    g = /^\/api\/plugins\/telemetry\/DEVICE\/([^/]+)\/values\/(timeseries|attributes\/(CLIENT_SCOPE|SERVER_SCOPE|SHARED_SCOPE))$/.exec(path)
      ?? /^\/api\/plugins\/rpc\/twoway\/([^/]+)$/.exec(path)
      ?? /^\/api\/v2\/alarm\/DEVICE\/([^/]+)$/.exec(path)
      ?? /^\/api\/alarm\/DEVICE\/([^/]+)$/.exec(path)
    if (!g) return tbError(res, 404, 'Requested resource not found!', 32)
    const dev = state.devices.get(g[1])
    if (!dev) return tbError(res, 404, 'Device with requested id wasn\'t found!', 31)
    if (!canSee(user, dev)) return tbError(res, 403, 'You don\'t have permission to perform this operation!', 20)

    if (m === 'GET' && g[0].includes('/values/timeseries')) {
      const keys = q.get('keys')?.split(',').filter(Boolean)
      if (q.get('startTs') === null) return send(res, 200, latestRows(dev, keys))
      const startTs = Number(q.get('startTs'))
      const endTs = Number(q.get('endTs')) || now()
      const limit = Number(q.get('limit')) || 100
      const out = {}
      const agg = q.get('agg')
      if (agg && agg !== 'NONE') {
        const interval = Number(q.get('interval'))
        if (!(interval > 0)) return tbError(res, 400, 'interval is required with agg', 31)
        for (const k of keys ?? Object.keys(dev.history)) {
          const rows = aggRows(dev, k, startTs, endTs, interval, agg, limit)
          if (rows.length) out[k] = rows
        }
        return send(res, 200, out)
      }
      for (const k of keys ?? Object.keys(dev.telemetry)) {
        const rows = historyRows(dev, k, startTs, endTs, limit, q.get('orderBy') === 'DESC')
        if (rows.length) out[k] = rows
      }
      return send(res, 200, out)
    }
    if (m === 'GET' && g[0].includes('/values/attributes/')) {
      return send(res, 200, attrRows(dev, g[3], q.get('keys')?.split(',').filter(Boolean)))
    }
    if (m === 'GET' && g[0].startsWith('/api/alarm/')) {
      const status = q.get('searchStatus')
      const list = dev.alarms.filter((a) => (status === 'ACTIVE' ? !a.cleared : status === 'CLEARED' ? a.cleared : true))
        .sort((a, b) => (q.get('sortOrder') === 'ASC' ? a.startTs - b.startTs : b.startTs - a.startTs))
      return send(res, 200, page(list.map((a) => alarmJson(dev, a)), q))
    }
    if (m === 'GET' && g[0].startsWith('/api/v2/alarm/')) {
      const types = q.get('typeList')?.split(',').filter(Boolean)
      const since = Number(q.get('startTime')) || 0
      const statuses = q.get('statusList')?.split(',').filter(Boolean)
      const wanted = (a) => !statuses || statuses.some((st) => (st === 'CLEARED' ? a.cleared : st === 'ACTIVE' ? !a.cleared : st === 'ACK' ? a.acknowledged : st === 'UNACK' ? !a.acknowledged : false))
      const list = dev.alarms.filter((a) => (!types || types.includes(a.type)) && a.startTs >= since && wanted(a))
        .sort((a, b) => (q.get('sortOrder') === 'ASC' ? a.startTs - b.startTs : b.startTs - a.startTs))
      return send(res, 200, page(list.map((a) => alarmJson(dev, a)), q))
    }
    if (m === 'POST' && g[0].startsWith('/api/plugins/rpc/twoway/')) {
      const b = await readJson(req)
      if (!b || typeof b.method !== 'string') return tbError(res, 400, 'Invalid request body', 31)
      state.calls.push({ id: dev.id, method: b.method, params: b.params ?? {}, at: now() })
      const mode = state.rpcModes.get(dev.id) ?? 'ok'
      if (mode === 'hang') {
        hung.add(res)
        res.on('close', () => hung.delete(res))
        return
      }
      if (mode === 'timeout') {
        const t = setTimeout(() => send(res, 408, { status: 408, message: 'Request Timeout', errorCode: 30, timestamp: now() }), 1000)
        res.on('close', () => clearTimeout(t))
        return
      }
      if (mode === 'offline') return send(res, 409, { status: 409, message: 'Device is not connected', errorCode: 31, timestamp: now() })
      if (mode === 'error') return send(res, 500, { status: 500, message: 'Internal server error', errorCode: 11, timestamp: now() })
      const board = typeof mode === 'object' && mode ? null : boardMethods[b.method]?.(dev, b.params ?? {})
      const answer = typeof mode === 'object' && mode ? mode : board ?? { status: 200, body: { ok: true } }
      send(res, answer.status ?? 200, answer.body)
      if ((answer.status ?? 200) === 200 && answer.body?.ok === true) {
        const effect = state.effects.get(`${dev.id}|${b.method}`)
        if (effect) applyPush(dev, { telemetry: effect })
      }
      return
    }
    return tbError(res, 404, 'Requested resource not found!', 32)
  }

  // ---- server ------------------------------------------------------------
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://mock')
    try {
      if (url.pathname.startsWith('/__mock/')) return await control(req, res, url.pathname)
      if (!url.pathname.startsWith('/api/')) return send(res, 404, { message: 'not found' })
      const s = state.scenario
      if (s.down) return void req.socket.destroy()
      if (s.slowMs) await new Promise((r) => setTimeout(r, s.slowMs))
      if (res.destroyed) return
      if (s.html502) {
        return send(res, 502, '<html><head><title>502 Bad Gateway</title></head><body><h1>502 Bad Gateway</h1></body></html>', 'text/html')
      }
      if (s.http500) return tbError(res, 500, 'Internal server error', 11)
      await api(req, res, url)
    } catch (e) {
      if (!res.headersSent) send(res, 500, { status: 500, message: String(e?.message ?? e) })
      else res.destroy()
    }
  })

  const wss = new WebSocketServer({ noServer: true })
  server.on('upgrade', (req, socket, head) => {
    const path = new URL(req.url, 'http://mock').pathname
    if (path !== '/api/ws' || state.scenario.down) {
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const client = { ws, user: null, subs: new Map() }
      sockets.add(client)
      ws.on('message', (data) => handleWsMessage(client, String(data)))
      ws.on('close', () => sockets.delete(client))
      ws.on('error', () => sockets.delete(client))
    })
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, resolve)
  })

  return {
    port: server.address().port,
    close() {
      closeAllSockets()
      dropHung()
      dropTimers()
      return new Promise((resolve) => {
        wss.close()
        server.close(() => resolve())
        server.closeAllConnections()
      })
    },
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.MOCK_TB_PORT) || 18080
  const mock = await startMock({ port })
  console.log(`mock ThingsBoard on http://127.0.0.1:${mock.port}`)
  const stop = () => void mock.close().then(() => process.exit(0))
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}

