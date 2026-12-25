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
// the names the app reads from the same file (shop asset, request and result keys, dangerous methods)
const policy = JSON.parse(readFileSync(new URL('../../../thingsboard/rpc_policy.json', import.meta.url), 'utf8'))
const SHOP = policy.shop

const NULL_ID = '13814000-1dd2-11b2-8080-808080808080'
const TENANT_ID = 'e2e00000-0000-4000-8000-000000000001'
const CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000002'
const LOCKED_CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000003'
const NEW_CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000004'
const ASSET_PROFILE_ID = 'e2e00000-0000-4000-8000-0000000000b1'
const BOARD_PROFILE_ID = 'e2e00000-0000-4000-8000-0000000000b2'
// fake registration values the shop screen shows (never real ones)
const PROVISION = { key: 'e2e-provision-key', secret: 'e2e-provision-secret' }
const BASE_URL = 'http://localhost:5174'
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
    authority: 'CUSTOMER_USER', customerId: LOCKED_CUSTOMER_ID, firstName: 'Locked', role: null, locked: true,
  },
  {
    email: accounts.technician.email, password: accounts.technician.password, id: 'e2e00000-0000-4000-8000-0000000000a4',
    authority: 'TENANT_ADMIN', customerId: null, firstName: 'ช่างตัวอย่าง', role: 'technician',
  },
  {
    email: 'newcustomer@e2e.test', password: accounts.customer.password, id: 'e2e00000-0000-4000-8000-0000000000a5',
    authority: 'CUSTOMER_USER', customerId: NEW_CUSTOMER_ID, firstName: 'ลูกค้าใหม่', role: null,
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
const CFG_PUMP_SIM = {
  water_set1_on: 1800, water_set1_off: 1800, water_set2_on: 1800, water_set2_off: 900,
  water_set1_start_phase: 'on', water_set2_start_phase: 'on', water_auto_start: true,
  relay1_polarity: 'active_low',
  wash_on: 180, wash_off: 14400, wash_start_phase: 'on', wash_auto_start: true,
}
const CFG_COOLING_SIM = {
  points: [
    { temp_c: 26, temp_c_x10: 260, output_mv: 0, output_volts: 0 },
    { temp_c: 27, temp_c_x10: 270, output_mv: 4950, output_volts: 4.95 },
    { temp_c: 28, temp_c_x10: 280, output_mv: 10000, output_volts: 10 },
  ],
  curve_type: 'linear', auto_enable: true, min_off_sec: 180, test_timeout_sec: 60, mode: 'auto', cooling_relay_polarity: 'active_low',
  limits: { min_off_sec_min: 120, min_off_sec_max: 86400, min_points: 2, max_points: 8, max_output_mv: 10000 },
}
const WIFI_SIM = {
  ssid: 'Home-Net', ip: '192.168.1.20', auto: true,
  profiles: [{ ssid: 'Home-Net', connected: true }, { ssid: 'Old-Shed', connected: false }],
}
const SIM_VOLTAGE_RULE = {
  id: 3, name: 'แรงดันไฟผิดปกติ', signal: 'pump_voltage_v', condition: 'outside', lo: 200, hi: 245, enabled: true,
}

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v)
}

function entries(obj) {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, { value: structuredClone(v), ts: null }]))
}

/** Compute deterministic simulated water/power/run values at `ts` aligned to `endTs` and `HEALTHY`. */
function simPoint(ts, variant, endTs, originTs) {
  const MIN = 60_000
  const HOUR = 60 * MIN
  const DAY = 24 * HOUR
  const age = endTs - ts
  const elapsed = ts - originTs
  const d = new Date(ts)
  const hourOfDay = d.getHours() + d.getMinutes() / 60
  const wave = Math.sin(((hourOfDay - 8) / 24) * Math.PI * 2)

  let temp = 26.3 - variant * 0.3 + wave * 0.85
  if (age >= 9.5 * HOUR && age <= 10.5 * HOUR) temp = 29.1 - variant * 0.2
  else if (age >= 96 * HOUR && age <= 98 * HOUR) temp = 28.9 - variant * 0.2
  if (ts === endTs) temp = HEALTHY.pt100_temp_c

  let ph = 7.55 - variant * 0.1 + Math.sin(((hourOfDay - 6) / 24) * Math.PI * 2) * 0.18
  if (ts === endTs) ph = HEALTHY.water_ph

  // Pump runs 5h15m with a 45m stop window every 6h; phase aligns at endTs (62d = 248 * 6h)
  const stopPos = elapsed % (6 * HOUR)
  const pumpOn = ts === endTs ? HEALTHY.relay1_on : !(stopPos >= 3 * HOUR + 45 * MIN && stopPos < 4 * HOUR + 30 * MIN)
  const pumpW = ts === endTs
    ? HEALTHY.pump_power_w
    : pumpOn
      ? Math.round(180 + (1 - Math.cos(age / (2 * HOUR))) * (3 - variant * 0.5) + (1 - Math.cos(age / (3.7 * DAY))) * (2 - variant * 0.4))
      : 0

  let coolOn
  let chillerW
  if (ts === endTs) {
    coolOn = HEALTHY.cooling_on
    chillerW = HEALTHY.chiller_power_w
  } else if (temp >= 28.0) {
    // Thermal excursion: high chiller output (~810-840 W)
    coolOn = true
    chillerW = Math.round(825 - variant * 15 + 15 * Math.sin(age / (40 * MIN)))
  } else if (wave >= -0.15) {
    // Daytime / warmer hours: variable load (~600-800 W) with gentle day-to-day shift
    coolOn = true
    const dayFactor = Math.max(0, Math.min(1, (wave + 0.15) / 1.15))
    chillerW = Math.round(620 + dayFactor * (145 - variant * 25) + 25 * Math.sin(age / (3.5 * DAY)) + 15 * Math.sin(age / (90 * MIN)))
  } else {
    // Cool night hours: cycles off (0 W) and low maintenance (~180-240 W)
    coolOn = (elapsed % (2 * HOUR)) < 45 * MIN
    chillerW = coolOn ? Math.round(210 - variant * 20 + 25 * Math.cos(age / HOUR)) : 0
  }

  // Smoothly converge the final 20 min into HEALTHY telemetry so the live end never jumps
  if (age > 0 && age <= 20 * MIN) {
    const blend = 1 - age / (20 * MIN)
    temp = temp + (HEALTHY.pt100_temp_c - temp) * blend
    chillerW = Math.round(chillerW + (HEALTHY.chiller_power_w - chillerW) * blend)
    if (chillerW > 0) coolOn = true
  }

  const washOn = ts === endTs ? HEALTHY.wash_running : elapsed % (8 * HOUR) < 30 * MIN
  return {
    temp: Math.round(temp * 100) / 100,
    ph: Math.round(ph * 100) / 100,
    pumpOn,
    pumpW,
    coolOn,
    chillerW,
    washOn,
  }
}

/** Seed 32d water/power/runs + 62d cumulative energy history for interactive dev:mock simulate mode only. */
const SIM_HISTORY_MAX_AGE_MS = 5 * 60_000

function seedSimulateHistory(dev, variant, endTs) {
  const MIN = 60_000
  const HOUR = 60 * MIN
  const DAY = 24 * HOUR
  const start62 = endTs - 62 * DAY
  const start32 = endTs - 32 * DAY
  const denseFrom = endTs - 48 * HOUR

  const tempPts = []
  const phPts = []
  const pumpPowerPts = []
  const chillerPowerPts = []
  for (let ts = start32; ts <= endTs; ts += ts < denseFrom ? HOUR : 5 * MIN) {
    const pt = simPoint(ts, variant, endTs, start62)
    tempPts.push([ts, pt.temp])
    phPts.push([ts, pt.ph])
    pumpPowerPts.push([ts, pt.pumpW])
    chillerPowerPts.push([ts, pt.chillerW])
  }

  const pumpEnergyPts = []
  const chillerEnergyPts = []
  const energyDenseFrom = endTs - 72 * HOUR
  let pumpWh = 1000
  let chillerWh = 1000
  let prevEnergyTs = start62
  for (let ts = start62; ts <= endTs; ts += ts < energyDenseFrom ? HOUR : 15 * MIN) {
    const pt = simPoint(ts, variant, endTs, start62)
    const dtHours = (ts - prevEnergyTs) / HOUR
    if (dtHours > 0) {
      pumpWh += pt.pumpW * dtHours
      chillerWh += pt.chillerW * dtHours
    }
    pumpEnergyPts.push([ts, Math.round(pumpWh)])
    chillerEnergyPts.push([ts, Math.round(chillerWh)])
    prevEnergyTs = ts
  }

  const relayPts = []
  const coolingPts = []
  const washRunPts = []
  const washPhasePts = []
  for (let ts = start32; ts <= endTs; ts += ts < denseFrom ? 30 * MIN : 5 * MIN) {
    const pt = simPoint(ts, variant, endTs, start62)
    relayPts.push([ts, pt.pumpOn])
    coolingPts.push([ts, pt.coolOn])
    washRunPts.push([ts, pt.washOn])
    washPhasePts.push([ts, 'OFF'])
  }
  // Insert short 3-minute filter wash spans inside the last 48h without colliding with 5-minute grid ticks
  for (let t = denseFrom + 2 * HOUR; t < endTs - 10 * MIN; t += 6 * HOUR) {
    washPhasePts.push([t + MIN, 'ON'], [t + 4 * MIN, 'OFF'])
  }
  washPhasePts.sort((a, b) => a[0] - b[0])

  const generated = {
    pt100_temp_c: tempPts,
    water_ph: phPts,
    pump_power_w: pumpPowerPts,
    chiller_power_w: chillerPowerPts,
    pump_energy_wh: pumpEnergyPts,
    chiller_energy_wh: chillerEnergyPts,
    relay1_on: relayPts,
    cooling_on: coolingPts,
    wash_running: washRunPts,
    wash_phase: washPhasePts,
  }
  for (const [k, pts] of Object.entries(generated)) {
    if (!dev.customHistoryKeys.has(k)) dev.history[k] = pts
  }
  if (!dev.simHistoryEndTs) {
    dev.telemetry.pump_power_w = { value: HEALTHY.pump_power_w, ts: null }
    dev.telemetry.chiller_power_w = { value: HEALTHY.chiller_power_w, ts: null }
    dev.telemetry.pump_energy_wh = { value: Math.round(pumpWh), ts: null }
    dev.telemetry.chiller_energy_wh = { value: Math.round(chillerWh), ts: null }
    dev.telemetry.pump_voltage_v = { value: 228 - variant * 2, ts: null }
  }
  dev.simHistoryEndTs = endTs
}

function makeDevice(id, label, simulate = false) {
  const alarmRules =
    simulate && !RULES.some((r) => r.signal === 'pump_voltage_v') ? [...RULES, SIM_VOLTAGE_RULE] : RULES
  const dev = {
    id, name: id, label, type: 'fishpump', customerId: CUSTOMER_ID, active: true, ageSec: 0, firmwareId: null,
    server: entries({ tech: { name: 'ช่างเอ', phone: '0891112222' } }),
    telemetry: entries(HEALTHY),
    client: entries({
      alarm_rules: alarmRules,
      contract_version: 2,
      cfg_protection: CFG_PROTECTION,
      ...(simulate ? { cfg_pump: CFG_PUMP_SIM, cfg_cooling: CFG_COOLING_SIM, wifi: WIFI_SIM, tb_link: { fw_version: '0.5.0', device_name: id } } : {}),
    }),
    alarms: [],
    history: {}, // key -> [[ts, value], ...] for the aggregated queries, set through /__mock/history
    simVariant: id === 'pond-b' ? 1 : 0,
    simHistoryEndTs: 0,
    customHistoryKeys: new Set(), // keys explicitly overridden via /__mock/history
    createdTime: 1_760_000_000_000,
  }
  if (simulate) seedSimulateHistory(dev, dev.simVariant, Date.now())
  return dev
}

/** like CE 4.3.1 (bench 2026-12-03): an attribute written as digits-only text is stored as a number ("0812" -> 812) */
const castLikeTb = (b) =>
  Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v]))

function freshState(simulate = false) {
  const shop = {
    shop_name: 'ร้านปลาคราฟ',
    shop_phone: '0812345678',
    shop_info: JSON.stringify({
      since: 'ต.ค. 2568',
      hours: '09:00–18:00 ทุกวัน',
      after_hours: 'เรื่องอันตรายติดต่อได้ตลอด 24 ชม.',
      contact: 'ยินดีให้คำปรึกษาเรื่องบ่อและปั๊มน้ำ\nเปิดทุกวัน 09:00–18:00 น.',
      facebook: 'https://www.facebook.com/fishpump.example',
      line: '@fishpump',
    }),
  } // what the customer reads about the shop
  return {
    devices: new Map([
      ['pond-a', makeDevice('pond-a', 'บ่อหน้าบ้าน', simulate)],
      ['pond-b', makeDevice('pond-b', 'บ่อหลังบ้าน', simulate)],
    ]),
    scenario: { down: false, slowMs: 0, http500: false, html502: false, jwtTtlSec: DEFAULT_JWT_TTL_SEC, refreshFails: null },
    rpcModes: new Map(),
    effects: new Map(),
    calls: [],
    logins: [],
    jwts: new Map(), // jwt -> { email, exp (s) }
    refreshes: new Map(), // refresh token -> email
    shop,
    // the shop side (plan 3c): customers and their attributes, the shop's own, accounts, assets, packages
    customers: new Map([
      [CUSTOMER_ID, { id: CUSTOMER_ID, title: 'คุณสมชาย', phone: '0891234567', email: accounts.customer.email }],
      [NEW_CUSTOMER_ID, { id: NEW_CUSTOMER_ID, title: 'คุณลูกค้าใหม่', phone: null, email: 'newcustomer@e2e.test' }],
    ]),
    customerAttrs: new Map([
      [CUSTOMER_ID, shop],
      [NEW_CUSTOMER_ID, shop],
    ]),
    tenantAttrs: {
      shop_name: 'ร้านปลาคราฟ',
      shop_phone: '0812345678',
      shop_server: 'tb.e2e.test',
      shop_contact: 'ยินดีให้คำปรึกษาเรื่องบ่อและปั๊มน้ำ\nเปิดทุกวัน 09:00–18:00 น.',
      shop_facebook: 'https://www.facebook.com/fishpump.example',
      shop_line: '@fishpump',
    },
    extraUsers: [], // accounts made through the app
    deletedUserIds: new Set(), // built-in or extra user ids deleted via REST
    activations: new Map(), // activation token -> email
    mails: [], // activation mails the mock "sent": { to, link }
    mailServer: true,
    lastLogin: new Map(), // email -> ms
    assets: new Map(), // id -> { id, name, label, customerId, attrs: Map<key, { value, ts }> }
    relations: [],
    audit: [],
    requests: [], // every signed-in request: { email, authority, method, path }
    shopNoReply: false,
    otaPackages: [{ id: 'e2e-pkg-060', title: 'fishpump', type: 'FIRMWARE', version: '0.6.0', createdTime: 1_760_000_000_000 }],
    otaOutcome: new Map(), // device id or '*' -> 'ok' | 'rollback'
    measures: new Map(), // device id -> { startedAt, stopped, outcome, suggested }
    seq: 0,
    userSettings: new Map([[accounts.customer.email, { fishpump: { onboarded_at: 1_760_000_000_000 } }]]), // email -> the settings object ThingsBoard keeps per user
    userPhones: new Map([[accounts.customer.email, 'tel:0891234567']]), // email -> self-updated phone string
    passwords: new Map(), // email -> a password set by changePassword (a reset forgets it)
    acks: [], // alarms acknowledged over REST, as { alarmId, email }
    wifiScan: [
      { ssid: 'Koi-Shed-2G', rssi: -52, auth: 'WPA2', channel: 6, connected: false },
      { ssid: 'Neighbour-Net', rssi: -78, auth: 'WPA2', channel: 11, connected: false },
    ],
    wifiOutcome: { mode: 'joined', delayMs: 5000 },
    notifyUnavailable: false,
    notifyByUser: new Map(), // userId -> { telegram, levels, quiet, mutes, testError }
  }
}

const b64url = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url')
const fmt = (v) => (typeof v === 'string' ? v : v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v))

export async function startMock({ port = 18080, host = '127.0.0.1', simulate = process.env.MOCK_TB_SIMULATE === '1', appUrl = BASE_URL } = {}) {
  const inviteBase = appUrl.replace(/\/+$/, '')
  let state = freshState(simulate)
  const sockets = new Set() // { ws, user, subs: Map<cmdId, sub> }
  const hung = new Set() // responses that never answer (rpc hang)
  let alarmSeq = 0
  const wifiBusy = new Set() // devices with a staged Wi-Fi change
  const timers = new Set() // simulated board restarts, dropped on reset and close
  const later = (ms, fn) => {
    const t = setTimeout(() => {
      timers.delete(t)
      fn()
    }, ms)
    timers.add(t)
  }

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

  const allUsers = () => [...USERS, ...state.extraUsers].filter((u) => !state.deletedUserIds.has(u.id))
  const userByEmail = (email) => allUsers().find((u) => u.email === email)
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

  // full = GET /api/user/{id}. CE 4.3.1 (bench 2026-12-02) adds the login state only there:
  // list rows (/api/users, /api/customer/{id}/users) and the POST reply carry none of it
  const userJson = (u, full = false) => ({
    id: { entityType: 'USER', id: u.id },
    createdTime: 1_760_000_000_000,
    tenantId: { entityType: 'TENANT', id: TENANT_ID },
    customerId: { entityType: 'CUSTOMER', id: u.customerId ?? NULL_ID },
    email: u.email,
    authority: u.authority,
    firstName: u.firstName,
    lastName: null,
    name: u.email,
    phone: state.userPhones.get(u.email) ?? u.phone ?? null,
    additionalInfo: {
      ...(u.role ? { fishpump_role: u.role } : {}),
      ...(full ? { userActivated: u.activated !== false, userCredentialsEnabled: u.activated !== false } : {}),
      ...(full && state.lastLogin.has(u.email) ? { lastLoginTs: state.lastLogin.get(u.email) } : {}),
    },
  })

  const deviceJson = (d) => ({
    id: { entityType: 'DEVICE', id: d.id },
    createdTime: d.createdTime,
    tenantId: { entityType: 'TENANT', id: TENANT_ID },
    customerId: { entityType: 'CUSTOMER', id: d.customerId ?? NULL_ID },
    name: d.name, type: d.type, label: d.label,
    firmwareId: d.firmwareId ? { entityType: 'OTA_PACKAGE', id: d.firmwareId } : null,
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

  const ensureFreshSimHistory = (dev) => {
    if (!simulate) return
    const t = now()
    if (t - dev.simHistoryEndTs > SIM_HISTORY_MAX_AGE_MS) {
      seedSimulateHistory(dev, dev.simVariant, t)
    }
  }

  const historyRows = (dev, key, startTs, endTs, limit, desc) => {
    ensureFreshSimHistory(dev)
    if (simulate && Array.isArray(dev.history[key])) {
      return dev.history[key]
        .filter(([ts]) => ts >= startTs && ts <= endTs)
        .sort((a, b) => (desc ? b[0] - a[0] : a[0] - b[0]))
        .slice(0, limit)
        .map(([ts, value]) => ({ ts, value: fmt(value) }))
    }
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
    ensureFreshSimHistory(dev)
    const buckets = new Map()
    for (const [ts, value] of dev.history[key] ?? []) {
      if (ts < startTs || ts >= endTs || value === null || value === undefined || value === '' || !isNum(Number(value))) continue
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
      for (const [k, e] of Object.entries(dev.server ?? {})) if (!keys || keys.includes(k)) rows.push({ key: k, value: e.value, lastUpdateTs: tsOf(e, dev) })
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
  const UI_TELEMETRY_KEYS = [
    'pt100_temp_c', 'water_ph', 'pump_voltage_v',
    'dry_run_state', 'dry_run_trips', 'pump_is_running', 'relay1_on', 'flow_on',
    'wash_running', 'wash_phase', 'wash_countdown_sec',
    'cooling_mode_name', 'cooling_on', 'cooling_sensor_state', 'cooling_fault_code',
    'cooling_duty_pct', 'chiller_power_w', 'pump_power_w',
  ]
  const UI_ACCOUNTS = [accounts.customer.email, 'newcustomer@e2e.test']
  const control = async (req, res, path) => {
    if (req.method === 'GET' && path === '/__mock/') {
      const html = readFileSync(new URL('./control-ui.html', import.meta.url), 'utf8')
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-length': Buffer.byteLength(html),
      })
      return res.end(html)
    }
    if (req.method === 'GET' && path === '/__mock/health') return send(res, 200, { ok: true })
    if (req.method === 'GET' && path === '/__mock/calls') return send(res, 200, state.calls)
    if (req.method === 'GET' && path === '/__mock/acks') return send(res, 200, state.acks)
    if (req.method === 'GET' && path === '/__mock/logins') return send(res, 200, state.logins)
    if (req.method === 'GET' && path === '/__mock/requests') return send(res, 200, state.requests)
    if (req.method === 'GET' && path === '/__mock/mails') return send(res, 200, state.mails)
    if (req.method === 'GET' && path === '/__mock/relations') return send(res, 200, state.relations)
    if (req.method === 'GET' && path === '/__mock/assets') {
      return send(res, 200, [...state.assets.values()].map((a) => ({ ...a, attrs: Object.fromEntries([...a.attrs].map(([k, e]) => [k, e.value])) })))
    }
    if (req.method === 'GET' && path === '/__mock/customers') {
      return send(res, 200, [...state.customers.values()].map((c) => ({ ...c, attrs: state.customerAttrs.get(c.id) ?? {} })))
    }
    // the shop profile as the app sees it: the profile asset when there is one, else the tenant attributes
    if (req.method === 'GET' && path === '/__mock/tenant') {
      const profile = [...state.assets.values()].find((a) => a.name === 'fishpump-shop-profile')
      return send(res, 200, profile ? Object.fromEntries([...profile.attrs].map(([k, e]) => [k, e.value])) : state.tenantAttrs)
    }
    if (req.method === 'GET' && path === '/__mock/users') {
      return send(res, 200, allUsers().map((u) => ({ email: u.email, authority: u.authority, customerId: u.customerId, role: u.role, activated: u.activated !== false })))
    }
    if (req.method === 'GET' && path === '/__mock/devices') {
      return send(res, 200, [...state.devices.values()].map((d) => ({
        id: d.id, name: d.name, label: d.label, customerId: d.customerId, active: d.active, firmwareId: d.firmwareId,
        server: Object.fromEntries(Object.entries(d.server ?? {}).map(([k, e]) => [k, e.value])),
      })))
    }
    if (req.method === 'GET' && path === '/__mock/state') {
      const notify = {}
      const onboarding = {}
      for (const email of UI_ACCOUNTS) {
        const u = userByEmail(email)
        const rec = u ? state.notifyByUser.get(u.id) : null
        notify[email] = rec ? { state: rec.telegram.state, username: rec.telegram.username } : { state: 'none', username: null }
        const raw = state.userSettings.get(email)?.fishpump?.onboarded_at
        onboarding[email] = typeof raw === 'number' ? raw : null
      }
      return send(res, 200, {
        scenario: { ...state.scenario },
        devices: [...state.devices.values()].map((d) => ({
          id: d.id,
          label: d.label,
          active: d.active,
          ageSec: d.ageSec,
          rpcMode: state.rpcModes.get(d.id) ?? 'ok',
          alarms: d.alarms,
          telemetry: Object.fromEntries(UI_TELEMETRY_KEYS.map((k) => [k, d.telemetry[k]?.value ?? null])),
        })),
        notify,
        onboarding,
      })
    }
    if (req.method !== 'POST') return send(res, 404, { message: 'no such control call' })
    const body = await readJson(req)
    if (body === null) return send(res, 400, { message: 'bad json' })

    if (path === '/__mock/reset') {
      closeAllSockets()
      dropHung()
      dropTimers()
      wifiBusy.clear()
      state = freshState(simulate)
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
        case 'http500': s.http500 = typeof body.on === 'boolean' ? body.on : true; break
        case 'html502': s.html502 = typeof body.on === 'boolean' ? body.on : true; break
        case 'jwtTtl':
          if (!isNum(body.sec)) return send(res, 400, { message: 'jwtTtl needs a number sec' })
          s.jwtTtlSec = body.sec
          break
        case 'refreshFails':
          s.refreshFails = body.status === null || body.status === 0 ? null : (Number(body.status) || 500)
          break
        default: return send(res, 400, { message: `unknown scenario ${body.name}` })
      }
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/customer') {
      for (const k of ['shop_name', 'shop_phone', 'shop_info']) {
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

    if (path === '/__mock/mailServer') {
      if (body.mode !== 'on' && body.mode !== 'off') return send(res, 400, { message: 'mailServer mode is on or off' })
      state.mailServer = body.mode === 'on'
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/shopNoReply') {
      state.shopNoReply = body.on !== false
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/otaOutcome') {
      if (body.mode !== 'ok' && body.mode !== 'rollback') return send(res, 400, { message: 'otaOutcome mode is ok or rollback' })
      state.otaOutcome.set(typeof body.id === 'string' ? body.id : '*', body.mode)
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/otaPackages') {
      if (!Array.isArray(body.packages)) return send(res, 400, { message: 'otaPackages needs packages' })
      state.otaPackages = body.packages.map((p, i) => ({
        id: p.id ?? `e2e-pkg-${i}`, title: p.title ?? 'fishpump', type: p.type ?? 'FIRMWARE', version: p.version, createdTime: p.createdTime ?? 1_760_000_000_000 + i,
      }))
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/register') return register(res, body)
    if (path === '/__mock/addCustomer') {
      const c = { id: newId('c0'), title: String(body.title), phone: body.phone ?? null, email: body.email ?? null }
      state.customers.set(c.id, c)
      state.customerAttrs.set(c.id, {})
      for (const id of body.devices ?? []) if (state.devices.has(id)) state.devices.get(id).customerId = c.id
      return send(res, 200, { ok: true, id: c.id })
    }

    if (path === '/__mock/addUser') {
      const email = typeof body.email === 'string' ? body.email.trim() : ''
      if (!email) return send(res, 400, { message: 'addUser needs email' })
      if (userByEmail(email)) return send(res, 400, { message: `duplicate user ${email}` })
      const u = {
        email,
        password: body.password ?? 'pw',
        id: newId('a0'),
        authority: body.authority === 'TENANT_ADMIN' ? 'TENANT_ADMIN' : 'CUSTOMER_USER',
        customerId: body.authority === 'TENANT_ADMIN' ? null : (body.customerId ?? CUSTOMER_ID),
        firstName: body.firstName ?? 'สมาชิก',
        role: body.role ?? null,
      }
      state.extraUsers.push(u)
      return send(res, 200, { ok: true, id: u.id })
    }
    if (path === '/__mock/onboarding') {
      const targetEmail = typeof body.email === 'string' ? body.email : accounts.customer.email
      const cur = state.userSettings.get(targetEmail) ?? {}
      const fp = { ...(cur.fishpump && typeof cur.fishpump === 'object' ? cur.fishpump : {}) }
      if (body.onboardedAt === null) delete fp.onboarded_at
      else fp.onboarded_at = typeof body.onboardedAt === 'number' ? body.onboardedAt : now()
      state.userSettings.set(targetEmail, { ...cur, fishpump: fp })
      return send(res, 200, { ok: true })
    }
    if (path === '/__mock/notify') {
      if (typeof body.unavailable === 'boolean') state.notifyUnavailable = body.unavailable
      const targetEmail = typeof body.email === 'string' ? body.email : accounts.customer.email
      const targetUser = userByEmail(targetEmail)
      if (!targetUser) return send(res, 404, { message: `no user ${targetEmail}` })
      const rec = notifyOf(targetUser)
      if (body.state === 'none' || body.state === 'linked' || body.state === 'broken') {
        rec.telegram = {
          state: body.state,
          username: body.state === 'none' ? null : (body.username !== undefined ? body.username : (rec.telegram.username ?? 'mock_user')),
        }
      }
      if ('testError' in body) rec.testError = body.testError
      if (body.levels && typeof body.levels === 'object') {
        if (typeof body.levels.warning === 'boolean') rec.levels.warning = body.levels.warning
        if (typeof body.levels.info === 'boolean') rec.levels.info = body.levels.info
      }
      if (body.quiet && typeof body.quiet === 'object') {
        if (typeof body.quiet.on === 'boolean') rec.quiet.on = body.quiet.on
        if (typeof body.quiet.from === 'string') rec.quiet.from = body.quiet.from
        if (typeof body.quiet.to === 'string') rec.quiet.to = body.quiet.to
      }
      return send(res, 200, { ok: true })
    }

    const dev = state.devices.get(body.id)
    if (!dev) return send(res, 404, { message: `no device ${body.id}` })

    if (path === '/__mock/bindShop') {
      // the state tb_setup.py leaves a bound board in: shop asset, its relation, bench_allow_direct false
      const name = `${SHOP.asset_name_prefix}${dev.name}`
      let asset = [...state.assets.values()].find((x) => x.name === name)
      if (!asset) {
        asset = { id: newId('c2'), name, label: dev.name, customerId: null, createdTime: now(), attrs: new Map() }
        state.assets.set(asset.id, asset)
        putAsset(asset, SHOP.bench_key, false)
        state.relations.push({ from: { id: asset.id, entityType: 'ASSET' }, to: { id: dev.id, entityType: 'DEVICE' }, type: SHOP.relation_type, typeGroup: 'COMMON' })
      }
      return send(res, 200, { ok: true, assetId: asset.id })
    }
    if (path === '/__mock/measure') {
      state.measures.set(dev.id, { ...(state.measures.get(dev.id) ?? {}), outcome: body.outcome ?? 'done', suggested: body.suggested ?? 12 })
      return send(res, 200, { ok: true })
    }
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
      dev.customHistoryKeys.add(body.key)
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

  /** the water-fill measurement: running for 3 s, then done (or no flow), the way a test set it with /__mock/measure */
  const measureView = (dev) => {
    const m = state.measures.get(dev.id)
    if (!m?.startedAt) return { state: 'idle', elapsed_ms: 0 }
    if (m.stoppedAt) return { state: 'stopped', elapsed_ms: m.stoppedAt - m.startedAt }
    const elapsed = now() - m.startedAt
    if (elapsed < 3000) return { state: 'running', elapsed_ms: elapsed }
    if (m.outcome === 'no_flow') return { state: 'no_flow', elapsed_ms: 3000 }
    return { state: 'done', elapsed_ms: 3000, suggested_prime_sec: m.suggested ?? 12 }
  }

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
        const nextId = Math.max(12, ...rules.map((r) => Number(r.id) || 0).filter((id) => id < 1000)) + 1
        rule = { ...p, id: nextId }
        rules.push(rule)
      } else {
        const i = rules.findIndex((r) => r.id === p.id)
        if (i >= 0) {
          rule = { ...p }
          rules[i] = rule
        } else if (Number.isInteger(p.id) && p.id >= 1000 && p.id <= 64999) {
          rule = { ...p }
          rules.push(rule)
        } else {
          return fail('not_found')
        }
      }
      applyPush(dev, { attributes: { alarm_rules: rules } })
      return okBody({ rule })
    },
    'alarms.rules.delete': (dev, p) => {
      if (!Number.isInteger(p.id)) return fail('missing_field', 'id')
      const cur = attrValue(dev, 'alarm_rules')
      const rules = Array.isArray(cur) ? [...cur] : []
      const i = rules.findIndex((r) => r.id === p.id)
      if (i < 0) return fail('not_found')
      rules.splice(i, 1)
      applyPush(dev, { attributes: { alarm_rules: rules } })
      return okBody({ deleted: p.id })
    },
    'alarms.ack': (_dev, p) => (p.all === true || Number.isInteger(p.id) ? okBody({ acked: 1 }) : fail('missing_field', 'id')),
    'protection.set': (dev, p) => {
      const cur = attrValue(dev, 'cfg_protection')
      if (!cur || typeof cur !== 'object') return fail('unavailable')
      if (JSON.stringify(p).length > 384) return fail('invalid_body')
      const pump = p.pump
      if (!pump || typeof pump !== 'object') return fail('missing_or_invalid_field', 'pump')
      for (const k of ['enabled', 'retry_backoff']) if (typeof pump[k] !== 'boolean') return fail('missing_or_invalid_field', k)
      for (const k of ['prime_sec', 'dry_trip_sec', 'retry_wait_min', 'max_retries']) {
        if (!Number.isInteger(pump[k]) || pump[k] < 0) return fail('missing_or_invalid_field', k)
        const [lo, hi] = cur.limits?.[k] ?? [0, Infinity]
        if (pump[k] < lo || pump[k] > hi) return fail('out_of_range', k)
      }
      const next = { ...cur, config_source: 'stored', pump: { ...cur.pump, ...pump } }
      applyPush(dev, { attributes: { cfg_protection: next } })
      return okBody({ pump: next.pump })
    },
    'protection.measure.set': (dev, p) => {
      const prev = state.measures.get(dev.id) ?? {}
      if (p.action === 'start') state.measures.set(dev.id, { ...prev, startedAt: now(), stoppedAt: null })
      else if (p.action === 'stop') state.measures.set(dev.id, { ...prev, stoppedAt: now() })
      else return fail('missing_or_invalid_field', 'action')
      return okBody(measureView(dev))
    },
    'protection.measure.get': (dev) => okBody(measureView(dev)),
    'cooling.config.set': (dev, p) => {
      const cur = attrValue(dev, 'cfg_cooling')
      if (!cur || typeof cur !== 'object') return fail('unavailable')
      if (JSON.stringify(p).length > 1536) return fail('invalid_body')
      if ('cooling_relay_polarity' in p && p.cooling_relay_polarity !== cur.cooling_relay_polarity) return fail('read_only_field', 'cooling_relay_polarity')
      if (p.mode === 'test_on') return fail('test_mode_not_persistent')
      const lim = cur.limits ?? {}
      const pts = p.points
      if (!Array.isArray(pts) || pts.length < (lim.min_points ?? 2) || pts.length > (lim.max_points ?? 8)) return fail('points_out_of_range')
      for (let i = 0; i < pts.length; i++) {
        const x10 = pts[i]?.temp_c_x10
        const mv = pts[i]?.output_mv
        if (!Number.isInteger(x10) || x10 < -500 || x10 > 1500) return fail('temp_out_of_range', `points.${i}`)
        if (!Number.isInteger(mv) || mv < 0 || mv > Math.min(10000, lim.max_output_mv ?? 10000)) return fail('output_out_of_range', `points.${i}`)
        if (i > 0 && !(x10 > pts[i - 1].temp_c_x10)) return fail('points_not_increasing', `points.${i}`)
      }
      const minOff = p.min_off_sec
      if (!Number.isInteger(minOff) || minOff < (lim.min_off_sec_min ?? 120) || minOff > (lim.min_off_sec_max ?? 86400)) return fail('duration_out_of_range', 'min_off_sec')
      const next = {
        ...cur,
        points: pts.map((x) => ({ temp_c: x.temp_c_x10 / 10, temp_c_x10: x.temp_c_x10, output_mv: x.output_mv, output_volts: x.output_mv / 1000 })),
        min_off_sec: minOff,
        ...(typeof p.curve_type === 'string' ? { curve_type: p.curve_type } : {}),
        ...(typeof p.auto_enable === 'boolean' ? { auto_enable: p.auto_enable } : {}),
        ...(Number.isInteger(p.test_timeout_sec) ? { test_timeout_sec: p.test_timeout_sec } : {}),
        ...(typeof p.mode === 'string' ? { mode: p.mode } : {}),
      }
      applyPush(dev, { attributes: { cfg_cooling: next } })
      return okBody({ points: next.points, min_off_sec: next.min_off_sec })
    },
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

  // ---- plan 3c: the shop's side --------------------------------------------
  // boards that register themselves, the shop asset and its rule chain, customers and accounts, firmware packages.
  const newId = (prefix) => `e2e00000-0000-4000-8000-${prefix}${String(++state.seq).padStart(10, '0')}`
  const forbid = (res) => tbError(res, 403, "You don't have permission to perform this operation!", 20)
  const auditRow = (entityType, entityId, userName, actionType, actionData = {}) =>
    state.audit.push({ createdTime: now(), entityType, entityId, userName, actionType, actionData, actionStatus: 'SUCCESS' })

  /** These never go straight to a board: the policy's methods, and cooling.mode.set when its `mode` is a test mode (the field, not any text in the params). */
  const isDangerousCall = (method, params) => {
    if (policy.dangerous_methods.includes(method)) return true
    if (method !== 'cooling.mode.set') return false
    return policy.dangerous_cooling_modes.includes(params?.mode)
  }

  const simulateBoardAction = (dev, method, params) => {
    if (method === 'pump.stop' || (method === 'pump.control' && params?.system === 'water' && params?.action === 'stop')) {
      const resumeSec = isNum(params?.resume_after_min) ? Math.round(params.resume_after_min * 60) : 0
      later(150, () => applyPush(dev, {
        telemetry: { relay1_on: false, pump_is_running: false, pump_phase: 'IDLE', pump_countdown_sec: 0, pump_resume_sec: resumeSec, flow_on: false, pump_power_w: 0 },
      }))
      return
    }
    if (method === 'pump.start' || (method === 'pump.control' && params?.system === 'water' && params?.action === 'start')) {
      later(150, () => {
        for (const a of dev.alarms) {
          if (a.type === 'rule_65001' && !a.cleared) {
            a.cleared = true
            a.clearTs = now()
          }
        }
        applyPush(dev, {
          telemetry: { relay1_on: true, pump_is_running: true, pump_phase: 'ON', pump_resume_sec: 0, pump_countdown_sec: 1800, dry_run_state: 'monitor', dry_run_trips: 0, flow_on: false, pump_power_w: 180 },
        })
      })
      later(450, () => applyPush(dev, { telemetry: { flow_on: true } }))
      return
    }
    if (method === 'cooling.mode.set') {
      if (params?.mode === 'force_off') {
        later(150, () => applyPush(dev, { telemetry: { cooling_mode_name: 'force_off', cooling_on: false, cooling_duty_pct: 0, chiller_power_w: 0 } }))
      } else if (params?.mode === 'auto') {
        later(150, () => applyPush(dev, { telemetry: { cooling_mode_name: 'auto', cooling_on: true, cooling_duty_pct: 60, chiller_power_w: 620 } }))
      } else if (params?.mode === 'test_on') {
        later(150, () => applyPush(dev, { telemetry: { cooling_mode_name: 'test', cooling_on: true, cooling_duty_pct: 100, chiller_power_w: 980 } }))
      }
      return
    }
    if (method === 'pump.control' && params?.system === 'wash') {
      const cfg = attrValue(dev, 'cfg_pump')
      const onSec = isNum(cfg?.wash_on) ? cfg.wash_on : 180
      const offSec = isNum(cfg?.wash_off) ? cfg.wash_off : 14400
      const startPhase = cfg?.wash_start_phase === 'off' ? 'OFF' : 'ON'
      if (params?.action === 'start') {
        later(150, () => applyPush(dev, { telemetry: { wash_running: true, wash_phase: startPhase, wash_countdown_sec: startPhase === 'ON' ? onSec : offSec } }))
      } else if (params?.action === 'stop') {
        later(150, () => applyPush(dev, { telemetry: { wash_running: false, wash_phase: 'IDLE', wash_countdown_sec: 0 } }))
      }
    }
  }

  /** what the board answers to one command, and what the test asked to happen after a good answer */
  const runBoard = (dev, method, params, mode) => {
    const custom = typeof mode === 'object' && mode
    const blockedWait = !custom && simulate && method === 'pump.start' && dev.telemetry.dry_run_state?.value === 'wait'
    const board = custom ? null : blockedWait ? fail('dry_run_waiting') : boardMethods[method]?.(dev, params)
    const answer = custom ? mode : board ?? { status: 200, body: { ok: true } }
    const after = () => {
      if ((answer.status ?? 200) !== 200 || answer.body?.ok !== true) return
      const effect = state.effects.get(`${dev.id}|${method}`)
      if (effect) applyPush(dev, { telemetry: effect })
      else if (simulate) simulateBoardAction(dev, method, params)
    }
    return { answer, after }
  }

  const putAsset = (asset, key, value) => asset.attrs.set(key, { value, ts: now() })

  /** the fishpump_shop rule chain: check, find the board, call it, write apply_result a moment later */
  const runShopRequest = (asset, request) => {
    const requestId = typeof request?.request_id === 'string' && request.request_id ? request.request_id : null
    const method = typeof request?.method === 'string' && request.method ? request.method : null
    const result = (fields) =>
      later(300, () => putAsset(asset, SHOP.result_key, { request_id: requestId, method, ok: false, reply: null, error: null, ...fields }))
    const params = request?.params
    if (!requestId || !method || !params || typeof params !== 'object' || Array.isArray(params)) return result({ error: 'bad_request' })
    const rel = state.relations.find((r) => r.from.id === asset.id && r.type === SHOP.relation_type)
    const dev = rel && state.devices.get(rel.to.id)
    if (!dev) return result({ error: 'no_board' })
    if (!dev.active) return result({ error: 'board_offline' })
    state.calls.push({ id: dev.id, method, params, at: now(), via: 'shop', ...(state.shopNoReply ? { noReply: true } : {}) })
    if (state.shopNoReply) return // the chain dropped it: nothing is written, the board is not asked
    const mode = state.rpcModes.get(dev.id) ?? 'ok'
    if (mode === 'offline') return result({ error: 'board_offline' })
    if (mode === 'timeout' || mode === 'hang') return result({ error: 'no_reply' })
    if (mode === 'error') return result({ error: 'rpc_failed' })
    const { answer, after } = runBoard(dev, method, params, mode)
    const body = answer.body ?? {}
    const ok = (answer.status ?? 200) === 200 && body.ok === true
    after()
    result(ok ? { ok: true, reply: body } : { ok: false, reply: body, error: typeof body.error === 'string' ? body.error : 'rpc_failed' })
  }

  /** a board that registers itself: active after 2 s, first value after 4 s */
  const register = (res, body) => {
    const name = typeof body.name === 'string' && body.name ? body.name : `fishpump-${randomBytes(3).toString('hex')}`
    if (state.devices.has(name)) return send(res, 400, { message: `board ${name} already exists` })
    const dev = makeDevice(name, null)
    dev.customerId = null
    dev.active = false
    dev.telemetry = {}
    dev.createdTime = now()
    dev.client = { ...dev.client, ...entries({ tb_link: { device_name: name, fw_version: body.fw ?? '0.5.0' } }) }
    state.devices.set(name, dev)
    later(2000, () => applyPush(dev, { active: true }))
    later(4000, () => applyPush(dev, { telemetry: structuredClone(HEALTHY) }))
    return send(res, 200, { ok: true, id: name })
  }

  /** ThingsBoard queues a firmware job and the board then steps through it once a second */
  const startOta = (dev, pkg) => {
    const outcome = state.otaOutcome.get(dev.id) ?? state.otaOutcome.get('*') ?? 'ok'
    const link = attrValue(dev, 'tb_link') ?? {}
    const report = (fwState, extra = {}) => applyPush(dev, { telemetry: { fw_state: fwState, ...extra } })
    report('QUEUED', { fw_error: null })
    later(400, () => report('INITIATED'))
    ;['DOWNLOADING', 'DOWNLOADED', 'VERIFIED', 'UPDATING'].forEach((st, i) => later(1000 * (i + 1), () => report(st)))
    later(5000, () => {
      if (outcome === 'rollback') {
        report('FAILED', { fw_error: 'rolled_back', ...(link.fw_version ? { current_fw_version: link.fw_version } : {}) })
        return
      }
      applyPush(dev, {
        telemetry: { fw_state: 'UPDATED', current_fw_version: pkg.version },
        attributes: { tb_link: { ...link, fw_version: pkg.version } },
      })
    })
  }

  const customerJson = (c) => ({ id: { entityType: 'CUSTOMER', id: c.id }, createdTime: 1_760_000_000_000, title: c.title, phone: c.phone, email: c.email })
  const assetJson = (a) => ({
    id: { entityType: 'ASSET', id: a.id }, createdTime: a.createdTime, name: a.name, label: a.label, type: a.type ?? SHOP.asset_profile,
    customerId: { entityType: 'CUSTOMER', id: a.customerId ?? NULL_ID },
    assetProfileId: { entityType: 'ASSET_PROFILE', id: ASSET_PROFILE_ID },
  })
  const deviceInfo = (d) => ({ ...deviceJson(d), customerTitle: d.customerId ? (state.customers.get(d.customerId)?.title ?? null) : null })
  const rowsOf = (obj, keys) =>
    Object.entries(obj).filter(([k]) => !keys || keys.includes(k)).map(([key, value]) => ({ key, value, lastUpdateTs: 1_760_000_000_000 }))
  // CE 4.3.1 with no mail server (bench 2026-12-02): 500, errorCode 2, and the new user is not kept
  const mailError = (res) => tbError(res, 500, "Couldn't send user activation email", 2)
  const inviteLink = (token) => `${inviteBase}/login/createPassword?activateToken=${token}`
  const sorted = (list, q, pick) => [...list].sort((a, b) => (q.get('sortOrder') === 'DESC' ? -1 : 1) * (pick(a) < pick(b) ? -1 : pick(a) > pick(b) ? 1 : 0))

  /** the routes only the shop's own accounts may call (a customer gets 403); true when this request was one of them */
  const shopApi = async (req, res, url, user) => {
    const path = url.pathname
    const q = url.searchParams
    const T = (kind, id) => new RegExp(`^/api/plugins/telemetry/${kind}/([^/]+)/${id}$`)
    const VALUES = 'values/attributes/SERVER_SCOPE'
    const WRITE = 'attributes/SERVER_SCOPE'
    const routes = [
      ['GET', /^\/api\/tenant\/deviceInfos$/, () => {
        const list = [...state.devices.values()].filter((d) => !q.get('type') || d.type === q.get('type'))
        return send(res, 200, page(sorted(list, q, (d) => d.createdTime).map(deviceInfo), q))
      }],
      ['GET', /^\/api\/device\/([^/]+)$/, ([, id]) => {
        const dev = state.devices.get(id)
        return dev ? send(res, 200, deviceJson(dev)) : tbError(res, 404, "Device with requested id wasn't found!", 31)
      }],
      ['POST', /^\/api\/device$/, async () => {
        const b = await readJson(req)
        const dev = b && state.devices.get(b.id?.id)
        if (!dev) return tbError(res, 404, "Device with requested id wasn't found!", 31)
        if ('label' in b && b.label !== dev.label) {
          dev.label = b.label
          auditRow('DEVICE', dev.id, user.email, 'UPDATED')
        }
        const wanted = b.firmwareId?.id ?? null
        const changed = wanted !== dev.firmwareId
        dev.firmwareId = wanted
        const pkg = state.otaPackages.find((p) => p.id === wanted)
        if (changed && pkg) startOta(dev, pkg)
        return send(res, 200, deviceJson(dev))
      }],
      ['GET', /^\/api\/customers$/, () => send(res, 200, page(sorted([...state.customers.values()], q, (c) => c.title).map(customerJson), q))],
      ['POST', /^\/api\/customer$/, async () => {
        const b = await readJson(req)
        const title = typeof b?.title === 'string' ? b.title.trim() : ''
        if (!title) return tbError(res, 400, 'Customer title should be specified!', 31)
        const editId = typeof b?.id?.id === 'string' ? b.id.id : null
        if (editId) {
          if (!state.customers.has(editId)) return tbError(res, 404, 'Customer not found', 32)
          if ([...state.customers.values()].some((c) => c.id !== editId && c.title === title)) {
            return tbError(res, 400, 'Customer with such title already exists!', 31)
          }
          const updated = { id: editId, title, phone: b.phone ?? null, email: b.email ?? null }
          state.customers.set(editId, updated)
          return send(res, 200, customerJson(updated))
        }
        if ([...state.customers.values()].some((c) => c.title === title)) return tbError(res, 400, 'Customer with such title already exists!', 31)
        const c = { id: newId('c0'), title, phone: b.phone ?? null, email: b.email ?? null }
        state.customers.set(c.id, c)
        state.customerAttrs.set(c.id, {})
        return send(res, 200, customerJson(c))
      }],
      ['GET', /^\/api\/customer\/([^/]+)\/users$/, ([, id]) => send(res, 200, page(allUsers().filter((u) => u.customerId === id).map(userJson), q))],
      ['GET', /^\/api\/users$/, () => send(res, 200, page(allUsers().map(userJson), q))],
      ['POST', /^\/api\/user$/, async () => {
        const b = await readJson(req)
        if (b?.id?.id === user.id) {
          if ('phone' in b) {
            if (typeof b.phone === 'string' && b.phone.trim()) state.userPhones.set(user.email, b.phone.trim())
            else state.userPhones.delete(user.email)
          }
          return send(res, 200, userJson(user))
        }
        const email = typeof b?.email === 'string' ? b.email.trim() : ''
        if (!email) return tbError(res, 400, 'User email should be specified!', 31)
        if (userByEmail(email)) return tbError(res, 400, `User with email '${email}' already present in database!`, 31)
        const customerId = b.authority === 'CUSTOMER_USER' ? (b.customerId?.id ?? null) : null
        if (b.authority === 'CUSTOMER_USER' && !state.customers.has(customerId)) return tbError(res, 400, 'Customer not found', 31)
        if (url.searchParams.get('sendActivationMail') === 'true' && !state.mailServer) return mailError(res)
        const u = {
          email, password: null, id: newId('c1'), authority: b.authority === 'CUSTOMER_USER' ? 'CUSTOMER_USER' : 'TENANT_ADMIN', customerId,
          firstName: b.firstName ?? null,
          role: b.authority === 'CUSTOMER_USER' ? (b.additionalInfo?.fishpump_role === 'family' ? 'family' : null) : (b.additionalInfo?.fishpump_role ?? null),
          activated: false,
        }
        state.extraUsers.push(u)
        const token = `act-${randomBytes(12).toString('hex')}`
        state.activations.set(token, email)
        if (url.searchParams.get('sendActivationMail') === 'true') state.mails.push({ to: email, link: inviteLink(token) })
        return send(res, 200, userJson(u))
      }],
      // CE 4.3.1 (bench 2026-12-02): /activationLink is text/plain only (406 to a JSON-only Accept), /activationLinkInfo is
      // JSON { value, ttlMs }; both say 400 "User is already activated!" for an active account
      ['GET', /^\/api\/user\/([^/]+)\/activationLink(Info)?$/, ([, id, info]) => {
        const accept = req.headers.accept ?? '*/*'
        if (!info && !/text\/plain|text\/\*|\*\/\*/.test(accept)) return tbError(res, 406, 'No acceptable representation', 31)
        const u = allUsers().find((x) => x.id === id)
        const token = u && [...state.activations].find(([, email]) => email === u.email)?.[0]
        if (!token) return tbError(res, 400, 'User is already activated!', 31)
        return info ? send(res, 200, { value: inviteLink(token), ttlMs: 86_400_000 }) : send(res, 200, inviteLink(token), 'text/plain')
      }],
      ['POST', /^\/api\/user\/sendActivationMail$/, () => {
        const email = q.get('email') ?? ''
        const token = [...state.activations].find(([, e]) => e === email)?.[0]
        if (!token) return tbError(res, 400, 'User is already activated', 31)
        if (!state.mailServer) return mailError(res)
        state.mails.push({ to: email, link: inviteLink(token) })
        return send(res, 200)
      }],
      ['GET', /^\/api\/user\/([^/]+)\/token$/, ([, id]) => {
        const target = allUsers().find((x) => x.id === id)
        if (!target) return tbError(res, 404, "User with requested id wasn't found!", 31)
        if (target.activated === false) return tbError(res, 400, 'User is not activated!', 31)
        return send(res, 200, issue(target))
      }],
      ['GET', /^\/api\/user\/([^/]+)$/, ([, id]) => {
        const u = allUsers().find((x) => x.id === id)
        return u ? send(res, 200, userJson(u, true)) : tbError(res, 404, "User with requested id wasn't found!", 31)
      }],
      ['DELETE', /^\/api\/user\/([^/]+)$/, ([, id]) => {
        const target = allUsers().find((u) => u.id === id)
        if (!target) return tbError(res, 404, "User with requested id wasn't found!", 31)
        if (target.id === user.id) return tbError(res, 400, 'Cannot delete current user!', 31)
        for (const [token, email] of state.activations) if (email === target.email) state.activations.delete(token)
        state.deletedUserIds.add(id)
        const i = state.extraUsers.findIndex((u) => u.id === id)
        if (i >= 0) state.extraUsers.splice(i, 1)
        return send(res, 200)
      }],
      ['DELETE', /^\/api\/customer\/device\/([^/]+)$/, ([, did]) => {
        const dev = state.devices.get(did)
        if (!dev) return tbError(res, 404, 'Requested resource not found!', 32)
        dev.customerId = null
        auditRow('DEVICE', dev.id, user.email, 'UNASSIGNED_FROM_CUSTOMER')
        return send(res, 200, deviceJson(dev))
      }],
      ['DELETE', /^\/api\/customer\/([^/]+)$/, ([, id]) => {
        if (!state.customers.has(id)) return tbError(res, 404, 'Customer not found', 32)
        state.customers.delete(id)
        state.customerAttrs.delete(id)
        for (const dev of state.devices.values()) {
          if (dev.customerId === id) dev.customerId = null
        }
        for (const u of allUsers()) {
          if (u.customerId === id) {
            state.deletedUserIds.add(u.id)
            for (const [token, email] of state.activations) if (email === u.email) state.activations.delete(token)
          }
        }
        state.extraUsers = state.extraUsers.filter((u) => u.customerId !== id)
        return send(res, 200)
      }],
      ['POST', /^\/api\/customer\/([^/]+)\/device\/([^/]+)$/, ([, cid, did]) => {
        const dev = state.devices.get(did)
        if (!dev || !state.customers.has(cid)) return tbError(res, 404, 'Requested resource not found!', 32)
        dev.customerId = cid
        auditRow('DEVICE', dev.id, user.email, 'ASSIGNED_TO_CUSTOMER')
        return send(res, 200, deviceJson(dev))
      }],
      ['GET', /^\/api\/otaPackages$/, () => {
        const list = state.otaPackages.map((p) => ({ id: { entityType: 'OTA_PACKAGE', id: p.id }, createdTime: p.createdTime, title: p.title, type: p.type, version: p.version }))
        return send(res, 200, page(list, q))
      }],
      ['GET', /^\/api\/deviceProfiles$/, () => send(res, 200, page([{
        id: { entityType: 'DEVICE_PROFILE', id: BOARD_PROFILE_ID }, name: 'fishpump', provisionDeviceKey: PROVISION.key,
        profileData: { provisionConfiguration: { type: 'ALLOW_CREATE_NEW_DEVICES', provisionDeviceSecret: PROVISION.secret } },
      }], q))],
      ['GET', T('TENANT', VALUES), () => send(res, 200, rowsOf(state.tenantAttrs, q.get('keys')?.split(',')))],
      // CE 4.3.1 (bench 2026-12-02): a tenant admin reads the tenant's attributes but may not write them
      ['POST', T('TENANT', WRITE), async () => {
        const b = await readJson(req)
        if (!b || typeof b !== 'object' || !Object.keys(b).length) return tbError(res, 400, 'No attributes data found in request body!', 31)
        return tbError(res, 403, "You don't have permission to perform this operation!", 20)
      }],
      ['POST', T('CUSTOMER', WRITE), async ([, id]) => {
        const b = await readJson(req)
        if (!b || typeof b !== 'object' || !state.customers.has(id)) return tbError(res, 400, 'Invalid request', 31)
        Object.assign(state.customerAttrs.get(id), castLikeTb(b))
        return send(res, 200)
      }],
      ['GET', T('ASSET', VALUES), ([, id]) => {
        const a = state.assets.get(id)
        if (!a) return tbError(res, 404, 'Asset not found', 31)
        const keys = q.get('keys')?.split(',')
        return send(res, 200, [...a.attrs].filter(([k]) => !keys || keys.includes(k)).map(([key, e]) => ({ key, value: e.value, lastUpdateTs: e.ts })))
      }],
      ['POST', T('ASSET', WRITE), async ([, id]) => {
        const a = state.assets.get(id)
        const b = await readJson(req)
        if (!a || !b || typeof b !== 'object') return tbError(res, 400, 'Invalid request', 31)
        for (const [k, v] of Object.entries(castLikeTb(b))) putAsset(a, k, v)
        auditRow('ASSET', a.id, user.email, 'ATTRIBUTES_UPDATED', { entityId: { entityType: 'ASSET', id: a.id }, attributes: b })
        if (SHOP.request_key in b) runShopRequest(a, b[SHOP.request_key])
        return send(res, 200)
      }],
      ['POST', T('DEVICE', WRITE), async ([, id]) => {
        const dev = state.devices.get(id)
        const b = await readJson(req)
        if (!dev || !b || typeof b !== 'object') return tbError(res, 400, 'Invalid request', 31)
        dev.server ??= {}
        for (const [k, v] of Object.entries(castLikeTb(b))) dev.server[k] = { value: v, ts: now() }
        return send(res, 200)
      }],
      ['GET', /^\/api\/audit\/logs\/entity\/(DEVICE|ASSET)\/([^/]+)$/, ([, type, id]) => {
        const since = Number(q.get('startTime')) || 0
        const rows = state.audit.filter((r) => r.entityType === type && r.entityId === id && r.createdTime >= since)
          .sort((a, b) => b.createdTime - a.createdTime)
          .map((r) => ({ createdTime: r.createdTime, userName: r.userName, actionType: r.actionType, actionData: r.actionData, actionStatus: r.actionStatus }))
        return send(res, 200, page(rows, q))
      }],
      ['GET', /^\/api\/tenant\/assets$/, () => {
        const a = [...state.assets.values()].find((x) => x.name === q.get('assetName'))
        return a ? send(res, 200, assetJson(a)) : tbError(res, 404, "Asset with requested name wasn't found!", 31)
      }],
      ['POST', /^\/api\/asset$/, async () => {
        const b = await readJson(req)
        if (!b || typeof b.name !== 'string' || !b.name) return tbError(res, 400, 'Asset name should be specified!', 31)
        if ([...state.assets.values()].some((x) => x.name === b.name)) return tbError(res, 400, 'Asset with such name already exists!', 31)
        const a = { id: newId('c2'), name: b.name, type: typeof b.type === 'string' && b.type ? b.type : b.assetProfileId ? SHOP.asset_profile : 'default', label: b.label ?? null, customerId: null, createdTime: now(), attrs: new Map() }
        state.assets.set(a.id, a)
        return send(res, 200, assetJson(a))
      }],
      ['GET', /^\/api\/assetProfiles$/, () => send(res, 200, page([{ id: { entityType: 'ASSET_PROFILE', id: ASSET_PROFILE_ID }, name: SHOP.asset_profile }], q))],
      ['DELETE', /^\/api\/customer\/asset\/([^/]+)$/, ([, id]) => {
        const a = state.assets.get(id)
        if (!a) return tbError(res, 404, 'Asset not found', 31)
        a.customerId = null
        return send(res, 200, assetJson(a))
      }],
      ['GET', /^\/api\/relation$/, () => {
        const hit = state.relations.find((r) => r.from.id === q.get('fromId') && r.from.entityType === q.get('fromType')
          && r.type === q.get('relationType') && r.to.id === q.get('toId') && r.to.entityType === q.get('toType'))
        return hit ? send(res, 200, hit) : tbError(res, 404, 'Requested item wasn\'t found!', 32)
      }],
      ['POST', /^\/api\/relation$/, async () => {
        const b = await readJson(req)
        if (!b?.from?.id || !b?.to?.id || typeof b.type !== 'string') return tbError(res, 400, 'Invalid relation', 31)
        if (!state.relations.some((r) => r.from.id === b.from.id && r.to.id === b.to.id && r.type === b.type)) state.relations.push(b)
        return send(res, 200)
      }],
      ['POST', /^\/api\/alarm$/, async () => {
        const b = await readJson(req)
        const id = b?.id?.id
        if (!id) return tbError(res, 400, 'Invalid alarm', 31)
        for (const d of state.devices.values()) {
          const a = d.alarms.find((x) => x.id === id)
          if (!a) continue
          if (b.details && typeof b.details === 'object' && !Array.isArray(b.details)) {
            a.details = { ...(a.details ?? {}), ...b.details }
          }
          return send(res, 200, alarmJson(d, a))
        }
        return tbError(res, 404, "Alarm with requested id wasn't found!", 31)
      }],
    ]
    for (const [method, re, handle] of routes) {
      if (req.method !== method) continue
      const g = re.exec(path)
      if (!g) continue
      if (user.authority !== 'TENANT_ADMIN') {
        forbid(res)
        return true
      }
      await handle(g)
      return true
    }
    return false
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
      if (user?.activated === false) {
        state.logins.push({ username, ok: false })
        return tbError(res, 401, 'User account is not active', 10)
      }
      const ok = !!user && passwordOf(user) === b?.password
      state.logins.push({ username, ok })
      if (!ok) return tbError(res, 401, 'Invalid username or password', 10)
      state.lastLogin.set(user.email, now())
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
      // an invite made through the app has its own token and activates its own account
      const invited = path.endsWith('activate') && typeof token === 'string' ? userByEmail(state.activations.get(token)) : undefined
      if (token !== good && !invited) return tbError(res, 400, 'The link is invalid or has expired', 10)
      if (typeof b?.password !== 'string' || b.password.length < 6) return tbError(res, 400, 'Password must be at least 6 characters long', 45)
      if (invited) {
        state.activations.delete(token)
        invited.activated = true
        state.passwords.set(invited.email, b.password)
        state.lastLogin.set(invited.email, now())
        return tokenPairFor(res, invited)
      }
      return tokenPairFor(res, userByEmail(accounts.customer.email))
    }

    // login needed from here on
    const user = authed(req, res)
    if (!user) return
    state.requests.push({ email: user.email, authority: user.authority, method: m, path: url.pathname + url.search })
    if (state.requests.length > 5000) state.requests.shift()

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
    if (m === 'POST' && path === '/api/user' && user.authority !== 'TENANT_ADMIN') {
      const b = await readJson(req)
      if (!b || typeof b !== 'object' || (b.id?.id && b.id.id !== user.id && user.authority !== 'TENANT_ADMIN')) {
        return tbError(res, 403, "You don't have permission to perform this operation!", 20)
      }
      if ('phone' in b) {
        if (typeof b.phone === 'string' && b.phone.trim()) state.userPhones.set(user.email, b.phone.trim())
        else state.userPhones.delete(user.email)
      }
      return send(res, 200, userJson(user))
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
      const rows = Object.entries(state.customerAttrs.get(g[1]) ?? {})
        .filter(([k]) => !keys || keys.includes(k))
        .map(([key, value]) => ({ key, value, lastUpdateTs: 1_760_000_000_000 }))
      return send(res, 200, rows)
    }

    if (await shopApi(req, res, url, user)) return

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
      // a dangerous command sent straight to the board is dropped by the rule chain: nothing answers until the request times out
      if (isDangerousCall(b.method, b.params)) {
        state.calls.push({ id: dev.id, method: b.method, params: b.params ?? {}, at: now(), via: 'direct', dropped: true })
        const t = setTimeout(() => send(res, 408, { status: 408, message: 'Request Timeout', errorCode: 30, timestamp: now() }), 1000)
        res.on('close', () => clearTimeout(t))
        return
      }
      state.calls.push({ id: dev.id, method: b.method, params: b.params ?? {}, at: now(), via: 'direct' })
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
      const { answer, after } = runBoard(dev, b.method, b.params ?? {}, mode)
      auditRow('DEVICE', dev.id, user.email, 'RPC_CALL', { method: b.method })
      send(res, answer.status ?? 200, answer.body)
      after()
      return
    }
    return tbError(res, 404, 'Requested resource not found!', 32)
  }

  // ---- notify service mock (/notify/* or rewritten /*) --------------------
  const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/
  const notifyOf = (user) => {
    let rec = state.notifyByUser.get(user.id)
    if (!rec) {
      rec = {
        telegram: { state: 'none', username: null },
        onlineEnabled: true,
        defaultPondEnabled: true,
        channels: {
          telegram: { enabled: true, levels: { critical: true, warning: false, info: false } },
          email: { enabled: true, levels: { critical: true, warning: false, info: false } },
          webPush: { enabled: false, levels: { critical: true, warning: false, info: false }, available: false },
        },
        quiet: { on: false, from: '22:00', to: '07:00', includeCritical: false },
        ruleOwners: { system: true, shop: true, range: false, customer: false },
        pondPrefs: new Map(), // deviceId -> { deviceId, enabled, levels, ruleOwners, updatedAt }
        mutes: new Map(), // deviceId -> Set<number>
        testError: null,
      }
      state.notifyByUser.set(user.id, rec)
    }
    return rec
  }

  const notifySnapshot = (user, rec) => ({
    telegram: { ...rec.telegram },
    email: user.email,
    onlineEnabled: rec.onlineEnabled,
    defaultPondEnabled: rec.defaultPondEnabled,
    channels: {
      telegram: { enabled: rec.channels.telegram.enabled, levels: { ...rec.channels.telegram.levels } },
      email: { enabled: rec.channels.email.enabled, levels: { ...rec.channels.email.levels } },
      webPush: { enabled: false, levels: { ...rec.channels.webPush.levels }, available: false },
    },
    quiet: { ...rec.quiet },
    ruleOwners: { ...rec.ruleOwners },
    channelStatus: { email: 'dryrun', webPush: 'pending_https' },
  })

  const notifyBearer = (req) => {
    const h = req.headers.authorization ?? req.headers['x-authorization']
    return typeof h === 'string' && h.startsWith('Bearer ') ? h.slice(7) : null
  }

  const stripNotifyPrefix = (p) => (p.startsWith('/notify/') ? p.slice('/notify'.length) : p === '/notify' ? '/' : p)
  const isNotifyPath = (p) => {
    if (p.startsWith('/notify/')) return true
    const s = stripNotifyPrefix(p)
    return (
      s === '/me/notify'
      || s === '/me/ponds/notify'
      || /^\/me\/ponds\/[^/]+\/notify$/.test(s)
      || s === '/me/telegram'
      || s.startsWith('/me/telegram/')
      || s === '/me/mutes'
      || s.startsWith('/me/mutes/')
      || /^\/ponds\/[^/]+\/people$/.test(s)
    )
  }

  const notifyApi = async (req, res, url) => {
    if (state.notifyUnavailable) return send(res, 503, { error: 'unavailable' })
    const user = userForJwt(notifyBearer(req))
    if (!user) return send(res, 401, { error: 'unauthorized' })
    const rec = notifyOf(user)
    const p = stripNotifyPrefix(url.pathname)
    const m = req.method

    if (m === 'GET' && p === '/me/notify') {
      return send(res, 200, notifySnapshot(user, rec))
    }
    if (m === 'PUT' && p === '/me/notify') {
      const b = await readJson(req)
      if (!b || typeof b !== 'object' || Array.isArray(b)) return send(res, 400, { error: 'bad_json' })
      if (b.channels && typeof b.channels === 'object') {
        const tg = b.channels.telegram
        if (tg && typeof tg === 'object' && tg.levels && typeof tg.levels === 'object') {
          if (tg.levels.warning === true || tg.levels.info === true) {
            return send(res, 400, { error: 'telegram_critical_only' })
          }
        }
        const wp = b.channels.webPush
        if (wp && typeof wp === 'object' && wp.enabled === true) {
          return send(res, 400, { error: 'webpush_unavailable' })
        }
      }
      if (b.quiet && typeof b.quiet === 'object') {
        const nextFrom = typeof b.quiet.from === 'string' ? b.quiet.from : rec.quiet.from
        const nextTo = typeof b.quiet.to === 'string' ? b.quiet.to : rec.quiet.to
        if (!HHMM_RE.test(nextFrom) || !HHMM_RE.test(nextTo) || nextFrom === nextTo) {
          return send(res, 400, { error: 'invalid_quiet_hours' })
        }
      }
      if (typeof b.onlineEnabled === 'boolean') rec.onlineEnabled = b.onlineEnabled
      if (typeof b.defaultPondEnabled === 'boolean') rec.defaultPondEnabled = b.defaultPondEnabled
      if (b.channels && typeof b.channels === 'object') {
        const tg = b.channels.telegram
        if (tg && typeof tg === 'object') {
          if (typeof tg.enabled === 'boolean') rec.channels.telegram.enabled = tg.enabled
          if (tg.levels && typeof tg.levels.critical === 'boolean') rec.channels.telegram.levels.critical = tg.levels.critical
        }
        const em = b.channels.email
        if (em && typeof em === 'object') {
          if (typeof em.enabled === 'boolean') rec.channels.email.enabled = em.enabled
          if (em.levels && typeof em.levels === 'object') {
            for (const k of ['critical', 'warning', 'info']) {
              if (typeof em.levels[k] === 'boolean') rec.channels.email.levels[k] = em.levels[k]
            }
          }
        }
        const wp = b.channels.webPush
        if (wp && typeof wp === 'object' && wp.levels && typeof wp.levels === 'object') {
          for (const k of ['critical', 'warning', 'info']) {
            if (typeof wp.levels[k] === 'boolean') rec.channels.webPush.levels[k] = wp.levels[k]
          }
        }
      }
      if (b.quiet && typeof b.quiet === 'object') {
        if (typeof b.quiet.on === 'boolean') rec.quiet.on = b.quiet.on
        if (typeof b.quiet.from === 'string') rec.quiet.from = b.quiet.from
        if (typeof b.quiet.to === 'string') rec.quiet.to = b.quiet.to
        if (typeof b.quiet.includeCritical === 'boolean') rec.quiet.includeCritical = b.quiet.includeCritical
      }
      if (b.ruleOwners && typeof b.ruleOwners === 'object') {
        for (const k of ['system', 'shop', 'range', 'customer']) {
          if (typeof b.ruleOwners[k] === 'boolean') rec.ruleOwners[k] = b.ruleOwners[k]
        }
      }
      return send(res, 200, notifySnapshot(user, rec))
    }
    if (m === 'GET' && p === '/me/ponds/notify') {
      if (user.authority !== 'TENANT_ADMIN') return send(res, 403, { error: 'forbidden' })
      const list = [...rec.pondPrefs.values()].sort((a, b) => a.deviceId.localeCompare(b.deviceId))
      return send(res, 200, list)
    }
    const pondPrefMatch = /^\/me\/ponds\/([^/]+)\/notify$/.exec(p)
    if (pondPrefMatch && (m === 'PUT' || m === 'DELETE')) {
      if (user.authority !== 'TENANT_ADMIN') return send(res, 403, { error: 'forbidden' })
      const deviceId = decodeURIComponent(pondPrefMatch[1])
      const dev = state.devices.get(deviceId)
      if (!dev) return send(res, 404, { error: 'device_not_found' })
      if (!canSee(user, dev)) return send(res, 403, { error: 'forbidden' })
      if (m === 'PUT') {
        const b = await readJson(req)
        if (
          !b || typeof b !== 'object'
          || typeof b.enabled !== 'boolean'
          || !b.levels || typeof b.levels !== 'object'
          || !b.ruleOwners || typeof b.ruleOwners !== 'object'
        ) {
          return send(res, 400, { error: 'invalid_pond_prefs' })
        }
        const saved = {
          deviceId,
          enabled: b.enabled,
          levels: {
            critical: Boolean(b.levels.critical),
            warning: Boolean(b.levels.warning),
            info: Boolean(b.levels.info),
          },
          ruleOwners: {
            system: Boolean(b.ruleOwners.system),
            shop: Boolean(b.ruleOwners.shop),
            range: Boolean(b.ruleOwners.range),
            customer: Boolean(b.ruleOwners.customer),
          },
          updatedAt: now(),
        }
        rec.pondPrefs.set(deviceId, saved)
        return send(res, 200, saved)
      }
      rec.pondPrefs.delete(deviceId)
      return send(res, 204)
    }
    if (m === 'POST' && p === '/me/telegram/link') {
      const tok = randomBytes(6).toString('hex')
      if (simulate) {
        const handle = user.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_') || 'fishpump_user'
        later(1200, () => {
          if (state.notifyByUser.get(user.id) === rec) rec.telegram = { state: 'linked', username: handle }
        })
      }
      return send(res, 200, { url: `https://t.me/fishpump_bot?start=${tok}`, expiresAt: now() + 600_000 })
    }
    if (m === 'GET' && p === '/me/telegram') {
      return send(res, 200, { ...rec.telegram })
    }
    if (m === 'POST' && p === '/me/telegram/test') {
      if (rec.telegram.state !== 'linked') return send(res, 200, { ok: false, error: rec.telegram.state === 'none' ? 'not_linked' : (rec.testError ?? 'blocked') })
      if (rec.testError) return send(res, 200, { ok: false, error: rec.testError })
      const pauseReason = !rec.onlineEnabled
        ? 'online_off'
        : !rec.channels.telegram.enabled
          ? 'channel_off'
          : !rec.channels.telegram.levels.critical
            ? 'critical_off'
            : undefined
      return send(res, 200, pauseReason ? { ok: true, deliveryPaused: true, pauseReason } : { ok: true })
    }
    if (m === 'DELETE' && p === '/me/telegram') {
      rec.telegram = { state: 'none', username: null }
      return send(res, 200, { ok: true })
    }
    if (m === 'GET' && p === '/me/mutes') {
      const list = []
      for (const [deviceId, ids] of rec.mutes) {
        for (const ruleId of ids) list.push({ deviceId, ruleId })
      }
      return send(res, 200, list)
    }
    const muteMatch = /^\/me\/mutes\/([^/]+)\/(\d+)$/.exec(p)
    if (muteMatch && (m === 'PUT' || m === 'DELETE')) {
      const deviceId = decodeURIComponent(muteMatch[1])
      const ruleId = Number(muteMatch[2])
      const dev = state.devices.get(deviceId)
      if (!dev) return send(res, 404, { error: 'device_not_found' })
      if (!canSee(user, dev)) return send(res, 403, { error: 'forbidden' })
      if (m === 'PUT') {
        if (!rec.mutes.has(deviceId)) rec.mutes.set(deviceId, new Set())
        rec.mutes.get(deviceId).add(ruleId)
      } else {
        rec.mutes.get(deviceId)?.delete(ruleId)
      }
      return send(res, 204)
    }
    const pplMatch = /^\/ponds\/([^/]+)\/people$/.exec(p)
    if (m === 'GET' && pplMatch) {
      const dev = state.devices.get(decodeURIComponent(pplMatch[1]))
      if (!dev) return send(res, 404, { error: 'device_not_found' })
      if (!canSee(user, dev)) return send(res, 403, { error: 'forbidden' })
      const people = allUsers()
        .filter((u) => u.customerId && u.customerId === dev.customerId)
        .map((u) => ({
          id: u.id,
          name: u.firstName ?? u.email,
          role: u.role ?? 'customer',
          telegram: notifyOf(u).telegram.state,
        }))
      return send(res, 200, people)
    }
    return send(res, 404, { error: 'not_found' })
  }

  // ---- server ------------------------------------------------------------
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://mock')
    try {
      if (req.method === 'GET' && url.pathname === '/__mock') {
        res.writeHead(302, { location: '/__mock/' })
        return res.end()
      }
      if (url.pathname.startsWith('/__mock/')) return await control(req, res, url.pathname)
      if (isNotifyPath(url.pathname)) return await notifyApi(req, res, url)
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
  const port = process.env.MOCK_TB_PORT !== undefined ? Number(process.env.MOCK_TB_PORT) : 18080
  const mock = await startMock({ port })
  console.log(`mock ThingsBoard on http://127.0.0.1:${mock.port}`)
  const stop = () => void mock.close().then(() => process.exit(0))
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}

