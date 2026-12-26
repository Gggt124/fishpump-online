import { spawn, type ChildProcess } from 'node:child_process'
import accounts from '../../e2e/mock-tb/accounts.json'

function startServer(port: number, simulate: boolean): Promise<{ base: string; stop: () => Promise<void> }> {
  return new Promise((resolve, reject) => {
    const child: ChildProcess = spawn(process.execPath, ['e2e/mock-tb/server.mjs'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        MOCK_TB_PORT: String(port),
        ...(simulate ? { MOCK_TB_SIMULATE: '1' } : {}),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = ''
    let err = ''
    const stop = () =>
      new Promise<void>((done) => {
        if (child.exitCode !== null || child.killed) return done()
        child.once('exit', () => done())
        child.kill()
      })
    child.stdout?.on('data', (chunk) => {
      out += chunk.toString()
      const m = /mock ThingsBoard on (http:\/\/127\.0\.0\.1:\d+)/.exec(out)
      if (m) resolve({ base: m[1], stop })
    })
    child.stderr?.on('data', (chunk) => {
      err += chunk.toString()
    })
    child.once('exit', (code) => {
      if (!/mock ThingsBoard on/.test(out)) reject(new Error(`mock-tb exited (${code}): ${err || out}`))
    })
  })
}

async function loginCustomer(base: string) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: accounts.customer.email, password: accounts.customer.password }),
  })
  expect(res.status).toBe(200)
  const { token } = (await res.json()) as { token: string }
  return token
}

async function rpc(base: string, token: string, method: string, params: Record<string, unknown> = {}) {
  const res = await fetch(`${base}/api/plugins/rpc/twoway/pond-a`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-authorization': `Bearer ${token}` },
    body: JSON.stringify({ method, params }),
  })
  expect(res.status).toBe(200)
  return res.json()
}

function parseVal(v: string) {
  try {
    return JSON.parse(v)
  } catch {
    return v
  }
}

async function telemetry(base: string, token: string) {
  const res = await fetch(`${base}/api/plugins/telemetry/DEVICE/pond-a/values/timeseries`, {
    headers: { 'x-authorization': `Bearer ${token}` },
  })
  expect(res.status).toBe(200)
  const raw = (await res.json()) as Record<string, Array<{ value: string }>>
  return Object.fromEntries(Object.entries(raw).map(([k, arr]) => [k, parseVal(arr[0].value)]))
}

async function waitUntil<T>(fn: () => Promise<T>, pred: (v: T) => boolean, timeoutMs = 2500): Promise<T> {
  const start = Date.now()
  let last = await fn()
  while (!pred(last)) {
    if (Date.now() - start > timeoutMs) throw new Error(`Timed out; last=${JSON.stringify(last)}`)
    await new Promise((r) => setTimeout(r, 50))
    last = await fn()
  }
  return last
}

describe('mock-tb simulate mode', () => {
  test('default mode (simulate=false) leaves telemetry untouched on control RPCs for E2E determinism', async () => {
    const srv = await startServer(18091, false)
    try {
      const token = await loginCustomer(srv.base)
      await rpc(srv.base, token, 'cooling.mode.set', { mode: 'force_off' })
      await rpc(srv.base, token, 'pump.stop')
      await rpc(srv.base, token, 'pump.control', { system: 'wash', action: 'start' })
      await new Promise((r) => setTimeout(r, 250))
      const t = await telemetry(srv.base, token)
      expect(t.cooling_mode_name).toBe('auto')
      expect(t.pump_phase).toBe('ON')
      expect(t.wash_running).toBe(false)

      // No 30d simulated history or pump_voltage_v rule when simulate=false
      const now = Date.now()
      const day = 24 * 3_600_000
      const histRes = await fetch(
        `${srv.base}/api/plugins/telemetry/DEVICE/pond-a/values/timeseries?keys=pt100_temp_c,water_ph,pump_energy_wh,pump_power_w,chiller_power_w,relay1_on&startTs=${now - 30 * day}&endTs=${now}&interval=${day}&intervalType=MILLISECONDS&agg=AVG&limit=1000`,
        { headers: { 'x-authorization': `Bearer ${token}` } },
      )
      expect(histRes.status).toBe(200)
      expect(await histRes.json()).toEqual({})

      const attrRes = await fetch(`${srv.base}/api/plugins/telemetry/DEVICE/pond-a/values/attributes/CLIENT_SCOPE`, {
        headers: { 'x-authorization': `Bearer ${token}` },
      })
      const attrs = (await attrRes.json()) as Array<{ key: string; value: unknown }>
      const rules = attrs.find((a) => a.key === 'alarm_rules')?.value as Array<{ signal: string }>
      expect(rules.some((r) => r.signal === 'pump_voltage_v')).toBe(false)
    } finally {
      await srv.stop()
    }
  })

  test('MOCK_TB_SIMULATE=1 seeds 30d+ aggregated history, 24h run spans, and pump_voltage_v alarm rule', async () => {
    const srv = await startServer(18093, true)
    try {
      const token = await loginCustomer(srv.base)
      const now = Date.now()
      const day = 24 * 3_600_000

      // 1. alarm_rules includes pump_voltage_v (200-245 V)
      const attrRes = await fetch(`${srv.base}/api/plugins/telemetry/DEVICE/pond-a/values/attributes/CLIENT_SCOPE`, {
        headers: { 'x-authorization': `Bearer ${token}` },
      })
      const attrs = (await attrRes.json()) as Array<{ key: string; value: unknown }>
      const rules = attrs.find((a) => a.key === 'alarm_rules')?.value as Array<{ signal: string; condition: string; lo: number; hi: number; enabled: boolean }>
      expect(rules.find((r) => r.signal === 'pump_voltage_v')).toMatchObject({
        signal: 'pump_voltage_v',
        condition: 'outside',
        lo: 200,
        hi: 245,
        enabled: true,
      })

      // 2. 30d daily aggregated series for water, energy, and boolean run fractions
      const aggUrl = (keys: string, agg: string, days = 30) =>
        `${srv.base}/api/plugins/telemetry/DEVICE/pond-a/values/timeseries?keys=${keys}&startTs=${now - days * day}&endTs=${now}&interval=${day}&intervalType=MILLISECONDS&agg=${agg}&limit=1000`

      const avgRes = await fetch(aggUrl('pt100_temp_c,water_ph,relay1_on,cooling_on,wash_running', 'AVG'), {
        headers: { 'x-authorization': `Bearer ${token}` },
      })
      expect(avgRes.status).toBe(200)
      const avg = (await avgRes.json()) as Record<string, Array<{ ts: number; value: string }>>
      for (const k of ['pt100_temp_c', 'water_ph', 'relay1_on', 'cooling_on', 'wash_running']) {
        expect(avg[k]?.length, `${k} 30d AVG count`).toBeGreaterThanOrEqual(29)
      }
      for (const k of ['relay1_on', 'cooling_on', 'wash_running']) {
        const vals = avg[k].map((r) => Number(r.value))
        expect(vals.every((v) => Number.isFinite(v) && v >= 0 && v <= 1), `${k} AVG in 0..1`).toBe(true)
        expect(vals.some((v) => v > 0 && v < 1), `${k} has mixed on/off hours`).toBe(true)
      }

      const maxTempRes = await fetch(aggUrl('pt100_temp_c', 'MAX'), {
        headers: { 'x-authorization': `Bearer ${token}` },
      })
      const maxTemp = (await maxTempRes.json()) as { pt100_temp_c: Array<{ value: string }> }
      expect(maxTemp.pt100_temp_c.some((r) => Number(r.value) > 28.5)).toBe(true)

      // 3. 60d energy MIN/MAX covers both 30d current and 30d prior comparison windows
      const [eMinRes, eMaxRes] = await Promise.all([
        fetch(aggUrl('pump_energy_wh,chiller_energy_wh', 'MIN', 60), { headers: { 'x-authorization': `Bearer ${token}` } }),
        fetch(aggUrl('pump_energy_wh,chiller_energy_wh', 'MAX', 60), { headers: { 'x-authorization': `Bearer ${token}` } }),
      ])
      const eMin = (await eMinRes.json()) as Record<string, Array<{ ts: number; value: string }>>
      const eMax = (await eMaxRes.json()) as Record<string, Array<{ ts: number; value: string }>>
      for (const k of ['pump_energy_wh', 'chiller_energy_wh']) {
        expect(eMin[k]?.length, `${k} 60d MIN`).toBeGreaterThanOrEqual(59)
        expect(eMax[k]?.length, `${k} 60d MAX`).toBeGreaterThanOrEqual(59)
        const lastIdx = eMax[k].length - 1
        expect(Number(eMax[k][lastIdx].value)).toBeGreaterThan(Number(eMin[k][0].value))
      }

      // 3b. 24h (5m) and 30d (1d) pump_power_w and chiller_power_w AVG series are non-empty and varying
      const power24Res = await fetch(
        `${srv.base}/api/plugins/telemetry/DEVICE/pond-a/values/timeseries?keys=pump_power_w,chiller_power_w&startTs=${now - day}&endTs=${now}&interval=${5 * 60_000}&intervalType=MILLISECONDS&agg=AVG&limit=1000`,
        { headers: { 'x-authorization': `Bearer ${token}` } },
      )
      expect(power24Res.status).toBe(200)
      const power24 = (await power24Res.json()) as Record<string, Array<{ ts: number; value: string }>>
      for (const k of ['pump_power_w', 'chiller_power_w']) {
        expect(power24[k]?.length, `${k} 24h 5m AVG count`).toBeGreaterThanOrEqual(250)
        const vals = power24[k].map((r) => Number(r.value))
        expect(vals.every((v) => Number.isFinite(v) && v >= 0), `${k} 24h values finite >= 0`).toBe(true)
        expect(new Set(vals.map((v) => Math.round(v))).size, `${k} 24h has varying values`).toBeGreaterThan(2)
      }
      const p24Vals = power24.pump_power_w.map((r) => Number(r.value))
      expect(Math.min(...p24Vals)).toBe(0)
      expect(Math.max(...p24Vals)).toBeGreaterThanOrEqual(180)
      const c24Vals = power24.chiller_power_w.map((r) => Number(r.value))
      expect(Math.max(...c24Vals) - Math.min(...c24Vals)).toBeGreaterThanOrEqual(300)

      const power30Res = await fetch(aggUrl('pump_power_w,chiller_power_w', 'AVG', 30), {
        headers: { 'x-authorization': `Bearer ${token}` },
      })
      expect(power30Res.status).toBe(200)
      const power30 = (await power30Res.json()) as Record<string, Array<{ ts: number; value: string }>>
      for (const k of ['pump_power_w', 'chiller_power_w']) {
        expect(power30[k]?.length, `${k} 30d 1d AVG count`).toBeGreaterThanOrEqual(29)
        const vals = power30[k].map((r) => Number(r.value))
        expect(vals.every((v) => Number.isFinite(v) && v >= 0), `${k} 30d values finite >= 0`).toBe(true)
        expect(Math.max(...vals)).toBeGreaterThan(Math.min(...vals))
      }
      const c30Vals = power30.chiller_power_w.map((r) => Number(r.value))
      expect(Math.max(...c30Vals) - Math.min(...c30Vals)).toBeGreaterThan(10)

      // 4. 24h raw runs history has transitions for relay1_on, cooling_on, wash_phase
      const runsRes = await fetch(
        `${srv.base}/api/plugins/telemetry/DEVICE/pond-a/values/timeseries?keys=relay1_on,cooling_on,wash_phase&startTs=${now - 30 * 3_600_000}&endTs=${now}&limit=10000&orderBy=ASC&useStrictDataTypes=false`,
        { headers: { 'x-authorization': `Bearer ${token}` } },
      )
      const runs = (await runsRes.json()) as Record<string, Array<{ ts: number; value: string }>>
      expect(runs.relay1_on.some((p) => p.value === 'true')).toBe(true)
      expect(runs.relay1_on.some((p) => p.value === 'false')).toBe(true)
      expect(runs.cooling_on.some((p) => p.value === 'true')).toBe(true)
      expect(runs.cooling_on.some((p) => p.value === 'false')).toBe(true)
      expect(runs.wash_phase.some((p) => p.value === 'ON')).toBe(true)
      expect(runs.wash_phase.some((p) => p.value === 'OFF')).toBe(true)

      // 5. /__mock/reset re-seeds cleanly when simulate=true
      const resetRes = await fetch(`${srv.base}/__mock/reset`, { method: 'POST', body: '{}' })
      expect(resetRes.status).toBe(200)
      const token2 = await loginCustomer(srv.base)
      const afterReset = await fetch(aggUrl('pt100_temp_c', 'AVG'), { headers: { 'x-authorization': `Bearer ${token2}` } })
      const afterJson = (await afterReset.json()) as { pt100_temp_c?: unknown[] }
      expect(afterJson.pt100_temp_c?.length).toBeGreaterThanOrEqual(29)
    } finally {
      await srv.stop()
    }
  })

  test('MOCK_TB_SIMULATE=1 drives pump stop/start, chiller off/auto, wash start/stop, and seeds board attrs', async () => {
    const srv = await startServer(18092, true)
    try {
      const token = await loginCustomer(srv.base)

      // 1. Seeded client attributes exist (wash/cooling/wifi pages work out of the box)
      const attrRes = await fetch(`${srv.base}/api/plugins/telemetry/DEVICE/pond-a/values/attributes/CLIENT_SCOPE`, {
        headers: { 'x-authorization': `Bearer ${token}` },
      })
      const attrs = (await attrRes.json()) as Array<{ key: string }>
      expect(attrs.map((a) => a.key)).toEqual(expect.arrayContaining(['cfg_pump', 'cfg_cooling', 'wifi']))

      // 2. Timed pump stop -> stopped telemetry; plain start -> running flow telemetry; plain stop -> until_started
      await rpc(srv.base, token, 'pump.control', { system: 'water', action: 'stop', resume_after_min: 30 })
      const paused = await waitUntil(() => telemetry(srv.base, token), (t) => t.pump_phase === 'IDLE')
      expect(paused.pump_is_running).toBe(false)
      expect(paused.pump_resume_sec).toBe(1800)
      expect(paused.relay1_on).toBe(false)
      expect(paused.pump_power_w).toBe(0)

      await rpc(srv.base, token, 'pump.start')
      const started = await waitUntil(() => telemetry(srv.base, token), (t) => t.pump_phase === 'ON' && t.flow_on === true)
      expect(started.pump_is_running).toBe(true)
      expect(started.relay1_on).toBe(true)
      expect(started.pump_power_w).toBe(180)

      await rpc(srv.base, token, 'pump.stop')
      const stopped = await waitUntil(() => telemetry(srv.base, token), (t) => t.pump_phase === 'IDLE')
      expect(stopped.pump_resume_sec).toBe(0)

      // 3. Chiller force_off -> off telemetry; auto -> running telemetry
      await rpc(srv.base, token, 'cooling.mode.set', { mode: 'force_off' })
      const coolOff = await waitUntil(() => telemetry(srv.base, token), (t) => t.cooling_mode_name === 'force_off')
      expect(coolOff.cooling_on).toBe(false)
      expect(coolOff.cooling_duty_pct).toBe(0)
      expect(coolOff.chiller_power_w).toBe(0)

      await rpc(srv.base, token, 'cooling.mode.set', { mode: 'auto' })
      const coolOn = await waitUntil(() => telemetry(srv.base, token), (t) => t.cooling_mode_name === 'auto')
      expect(coolOn.cooling_on).toBe(true)
      expect(coolOn.cooling_duty_pct).toBe(60)
      expect(coolOn.chiller_power_w).toBe(620)

      // 4. Filter wash start -> washing telemetry; stop -> stopped telemetry
      await rpc(srv.base, token, 'pump.control', { system: 'wash', action: 'start' })
      const washing = await waitUntil(() => telemetry(srv.base, token), (t) => t.wash_running === true)
      expect(washing.wash_phase).toBe('ON')
      expect(washing.wash_countdown_sec).toBe(180)

      await rpc(srv.base, token, 'pump.control', { system: 'wash', action: 'stop' })
      const washStopped = await waitUntil(() => telemetry(srv.base, token), (t) => t.wash_running === false)
      expect(washStopped.wash_phase).toBe('IDLE')
      expect(washStopped.wash_countdown_sec).toBe(0)

      // 5. Telegram linking in simulate=true completes automatically after short delay
      const linkRes = await fetch(`${srv.base}/notify/me/telegram/link`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      expect(linkRes.status).toBe(200)
      const tg = await waitUntil(
        async () => (await (await fetch(`${srv.base}/notify/me/telegram`, { headers: { Authorization: `Bearer ${token}` } })).json()) as { state: string; username: string | null },
        (s) => s.state === 'linked',
        4000,
      )
      expect(tg.username).toBeTruthy()
    } finally {
      await srv.stop()
    }
  })
})
