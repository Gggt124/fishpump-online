import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { TbAlarm } from '@/tb/client'
import { HttpError } from '@/tb/http'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const NOW = Date.now()
const GOOD = {
  pt100_temp_c: 26.4,
  water_ph: 7.6,
  relay1_on: true,
  pump_phase: 'ON',
  pump_power_w: 180,
  chiller_power_w: 620,
  wifi_rssi_dbm: -55,
  cooling_on: true,
  cooling_duty_pct: 50,
}

const PROTECTION = {
  config_source: 'stored',
  limits: { prime_sec: [5, 120], dry_trip_sec: [3, 30], retry_wait_min: [1, 60], max_retries: [0, 5] },
  pump: { enabled: true, prime_sec: 15, dry_trip_sec: 10, retry_wait_min: 5, retry_backoff: true, max_retries: 3 },
}

const COOLING = {
  points: [
    { temp_c: 26, temp_c_x10: 260, output_mv: 0, output_volts: 0 },
    { temp_c: 27, temp_c_x10: 270, output_mv: 4950, output_volts: 4.95 },
    { temp_c: 28, temp_c_x10: 280, output_mv: 10000, output_volts: 10 },
  ],
  curve_type: 'linear',
  auto_enable: true,
  min_off_sec: 180,
  test_timeout_sec: 60,
  mode: 'auto',
  cooling_relay_polarity: 'active_low',
  limits: { min_off_sec_min: 120, min_off_sec_max: 86400, min_points: 2, max_points: 8, max_output_mv: 10000 },
}

const PUMP_CFG = {
  water_set1_on: 1800,
  water_set1_off: 1800,
  wash_on: 180,
  wash_off: 14400,
}

const ALARM_RULES = [
  { id: 1, name: 'pH ผิดช่วง', enabled: true, signal: 'water_ph', condition: 'outside', lo: 7.0, hi: 8.2, severity: 'warning' },
  { id: 2, name: 'อุณหภูมิผิดช่วง', enabled: true, signal: 'pt100_temp_c', condition: 'outside', lo: 24, hi: 28, severity: 'warning' },
  { id: 13, name: 'เตือนของลูกค้า', enabled: true, signal: 'pt100_temp_c', condition: 'above', threshold: 30, severity: 'warning' },
  { id: 1000, name: 'ไฟตกจากร้าน', enabled: true, signal: 'pump_voltage_v', condition: 'below', threshold: 195, severity: 'CRITICAL' },
]

interface Opts {
  user?: typeof OWNER
  telemetry?: Record<string, unknown>
  client?: Record<string, unknown>
  server?: Record<string, unknown>
  active?: boolean
}

function setup(o: Opts = {}): FakeTb {
  const tb = createFakeTb({
    user: o.user ?? OWNER,
    ponds: [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน' }],
    snapshots: {
      d1: makeSnapshot(
        {
          telemetry: { ...GOOD, ...o.telemetry },
          client: {
            tb_link: { device_name: 'fishpump-aa', fw_version: '0.4.0', ota_key_fp: '1fadb59d', ota_key_dev: false },
            wifi: { ssid: 'HomeWiFi', ip: '192.168.1.34', auto: true, profiles: [] },
            cfg_protection: PROTECTION,
            cfg_cooling: COOLING,
            cfg_pump: PUMP_CFG,
            alarm_rules: ALARM_RULES,
            ...o.client,
          },
          server: {
            active: o.active ?? true,
            tech: { name: 'ช่างบอย', phone: 'tel:0891112222' },
            ...o.server,
          },
        },
        NOW - 5000,
      ),
    },
  })
  tb.devices = [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน', customerId: 'c1', customerTitle: 'คุณสมชาย', firmwareId: null, createdTime: 1 }]
  tb.customers = [{ id: 'c1', title: 'คุณสมชาย', phone: '081-234-5678', email: null }]
  tb.deviceFw.d1 = { running: '0.4.0', state: null, error: null, stateTs: null, keyFp: '1fadb59d', devKey: false }
  tb.firmware = [{ id: 'fw1', version: '0.4.0', createdTime: 2 }]
  return tb
}

const alarm = (over: Partial<TbAlarm>): TbAlarm => ({
  id: 'a1',
  type: 'rule_1',
  severity: 'MAJOR',
  acknowledged: false,
  startTs: NOW - 3_600_000,
  name: 'น้ำร้อน',
  ruleId: 1,
  deviceId: 'd1',
  signal: 'pt100_temp_c',
  value: 30.1,
  status: 'ACTIVE',
  clearTs: null,
  shopAck: null,
  ...over,
})

afterEach(() => {
  vi.useRealTimers()
})

test('shop pond overview renders F shell, customer call & preview links, 4 tabs, telemetry, devices, and 24h MiniChart', async () => {
  const tb = setup()
  renderApp(tb, '/shop/pond/d1', { layout: 'desk' })

  const tabs = await screen.findByRole('tablist', { name: 'ส่วนของบ่อ' })
  expect(screen.getByRole('heading', { level: 1, name: 'บ่อหน้าบ้าน' })).toBeInTheDocument()
  expect(screen.getByText(/คุณสมชาย · บอร์ด fishpump-aa/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'โทรหาลูกค้า' })).toHaveAttribute('href', 'tel:0812345678')
  expect(await screen.findByRole('link', { name: 'ดูแบบที่ลูกค้าเห็น' })).toHaveAttribute('href', '/pond/d1?preview=1')

  for (const label of ['ภาพรวม', 'ตั้งค่าจากร้าน', 'บอร์ด', 'ประวัติ']) {
    expect(within(tabs).getByRole('tab', { name: label })).toBeInTheDocument()
  }

  expect(screen.getByText('26.4°')).toBeInTheDocument()
  expect(screen.getByText('7.6')).toBeInTheDocument()
  expect(screen.getByText('800 W')).toBeInTheDocument()
  const devicesCard = screen.getByRole('group', { name: 'อุปกรณ์' })
  expect(within(devicesCard).getByText('ปั๊มน้ำ')).toBeInTheDocument()
  expect(within(devicesCard).getByText('ชิลเลอร์')).toBeInTheDocument()
  expect(within(devicesCard).getByText('ล้างกรอง')).toBeInTheDocument()
  expect(within(devicesCard).getByText('กันปั๊มเดินแห้ง')).toBeInTheDocument()
  expect(screen.getByText('อุณหภูมิน้ำ 24 ชม.')).toBeInTheDocument()
  expect(localStorage.getItem('fp.pond')).toBe('d1')
})

test('an unknown pond shows empty message with link back to /shop', async () => {
  renderApp(setup(), '/shop/pond/zzz', { layout: 'phone' })
  expect(await screen.findByText('ไม่พบบ่อนี้ในบัญชี')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'บ่อทั้งหมด' })).toBeInTheDocument()
})

test('opening the pond screen never writes to ThingsBoard', async () => {
  const tb = setup()
  renderApp(tb, '/shop/pond/d1', { layout: 'desk' })
  await screen.findByRole('heading', { level: 1, name: 'บ่อหน้าบ้าน' })
  expect(tb.ensuredAssets).toEqual([])
  expect(tb.shopCalls).toEqual([])
  expect(tb.techWrites).toEqual([])
  expect(tb.rpcCalls).toEqual([])
})

test('locked pond shows bad hero and unlock button sending pump.start, disabled when offline', async () => {
  const user = userEvent.setup()
  const tb = setup({ telemetry: { dry_run_state: 'locked', dry_run_trips: 3 } })
  renderApp(tb, '/shop/pond/d1', { layout: 'phone' })

  expect(await screen.findByText(phrase('ต้องแก้ตอนนี้: ปั๊มน้ำถูกล็อก'))).toBeInTheDocument()
  const btn = screen.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })
  expect(btn).toBeEnabled()
  await user.click(btn)
  await waitFor(() => expect(tb.rpcCalls).toContainEqual({ deviceId: 'd1', method: 'pump.start', params: {} }))
  cleanup()

  const offTb = setup({ telemetry: { dry_run_state: 'locked', dry_run_trips: 3 }, active: false })
  renderApp(offTb, '/shop/pond/d1', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })).toBeDisabled()
})

test('ตั้งค่าจากร้าน tab shows shop settings and editable customer settings without the archived pond technician editor', async () => {
  const user = userEvent.setup()
  const tb = setup()
  renderApp(tb, '/shop/pond/d1', { layout: 'desk' })

  await user.click(await screen.findByRole('tab', { name: 'ตั้งค่าจากร้าน' }))
  expect(screen.getByText(phrase('ค่าส่วนนี้ลูกค้าแก้ไม่ได้ เห็นอย่างเดียว · บันทึกแล้วบอร์ดใช้ทันที'))).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'ตั้งค่าจากร้าน' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /กันปั๊มเดินแห้ง/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /กราฟความเย็น/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /กฎจากร้าน/ })).toBeInTheDocument()

  expect(screen.getByRole('heading', { name: 'ค่าฝั่งลูกค้า' })).toBeInTheDocument()
  expect(screen.getByText('ร้านแก้ได้ · ลูกค้าแก้เองได้ด้วย')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /ช่วงปกติของน้ำ/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /ตั้งเวลาปั๊ม/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /ล้างกรอง/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Wi‑Fi ของบอร์ด.*ต่ออยู่ · HomeWiFi/ })).toBeInTheDocument()
  expect(screen.getByText('1 กฎ')).toBeInTheDocument()

  expect(screen.queryByLabelText('ชื่อช่างประจำบ่อ')).toBeNull()
  expect(screen.queryByLabelText('เบอร์ช่างประจำบ่อ')).toBeNull()
  expect(screen.queryByRole('button', { name: 'บันทึกช่างประจำบ่อ' })).toBeNull()
  expect(tb.techWrites).toEqual([])
})

test('TechTab navigates to customer setting drawers and handles missing wifi snapshot', async () => {
  const user = userEvent.setup()
  const tb = setup({ client: { wifi: undefined } })
  const r = renderApp(tb, '/shop/pond/d1?tab=tech', { layout: 'desk' })

  expect(await screen.findByRole('button', { name: /Wi‑Fi ของบอร์ด.*ยังไม่ได้ค่าจากบอร์ด/ })).toBeInTheDocument()
  expect(await axe(r.container)).toHaveNoViolations()

  await user.click(screen.getByRole('button', { name: /ช่วงปกติของน้ำ/ }))
  await waitFor(() => expect(`${r.router.state.location.pathname}${r.router.state.location.search}`).toBe('/shop/pond/d1/safe?tab=tech'))
  const dlg = await screen.findByRole('dialog', { name: 'ช่วงปกติของน้ำ' })
  expect(dlg).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'ตั้งค่าจากร้าน' })).toHaveAttribute('aria-selected', 'true')
  await user.click(within(dlg).getByRole('button', { name: 'ปิด' }))
  await waitFor(() => expect(`${r.router.state.location.pathname}${r.router.state.location.search}`).toBe('/shop/pond/d1?tab=tech'))
  expect(screen.getByRole('tab', { name: 'ตั้งค่าจากร้าน' })).toHaveAttribute('aria-selected', 'true')
})

test('desktop overview hides ช่างประจำบ่อ and uses ตั้งค่าจากร้าน wording', async () => {
  const user = userEvent.setup()
  const tb = setup()
  renderApp(tb, '/shop/pond/d1', { layout: 'desk' })

  await screen.findByRole('heading', { level: 1, name: 'บ่อหน้าบ้าน' })
  expect(screen.getByRole('button', { name: /เปิดตั้งค่าจากร้าน/ })).toBeInTheDocument()
  expect(screen.queryByText('ช่างประจำบ่อ')).toBeNull()
  expect(screen.queryByText('ตั้งค่าช่าง')).toBeNull()
  await user.click(screen.getByRole('tab', { name: 'ตั้งค่าจากร้าน' }))
  expect(screen.queryByText('ช่างประจำบ่อ')).toBeNull()
  expect(tb.techWrites).toEqual([])
})

test('บอร์ด tab shows board name, version, key, Wi-Fi, IP, devKey warning, and offline note', async () => {
  const user = userEvent.setup()
  const tb = setup()
  tb.deviceFw.d1 = { running: '0.4.0', state: null, error: null, stateTs: null, keyFp: 'deadbeef', devKey: true }
  renderApp(tb, '/shop/pond/d1', { layout: 'desk' })

  await user.click(await screen.findByRole('tab', { name: 'บอร์ด' }))
  expect(screen.getByText('fishpump-aa')).toBeInTheDocument()
  expect(screen.getByText(/0\.4\.0/)).toBeInTheDocument()
  await waitFor(() => expect(screen.getByText(/deadbeef/)).toBeInTheDocument())
  expect(screen.getByText(/HomeWiFi/)).toBeInTheDocument()
  expect(screen.getByText('192.168.1.34')).toBeInTheDocument()
  expect(screen.getByText(phrase('บอร์ดนี้ใช้คีย์ทดสอบ อัปเดตทางเว็บของบอร์ดไม่ปลอดภัย'))).toBeInTheDocument()
  expect(screen.getByText(phrase('เปลี่ยนขาบอร์ดและตั้ง IP เอง ทำได้ที่หน้างานผ่านหน้าเว็บของบอร์ดเท่านั้น'))).toBeInTheDocument()
})

test('ประวัติ tab mixes alarms and audit rows newest first and keeps alarms on read errors', async () => {
  const user = userEvent.setup()
  const tb = setup()
  tb.alarms = { d1: [alarm({ id: 'a1', startTs: NOW - 3_600_000, name: 'น้ำร้อน' })] }
  tb.clearedAlarmList = { d1: [alarm({ id: 'a2', status: 'CLEARED', startTs: NOW - 9_000_000, clearTs: NOW - 8_000_000, name: 'ค่า pH' })] }
  tb.audit = {
    d1: [
      { ts: NOW - 600_000, user: 'tech@shop.co', action: 'RPC_CALL', data: { method: 'pump.start' }, ok: true },
      { ts: NOW - 700_000, user: 'tech@shop.co', action: 'LOGIN', data: null, ok: true },
    ],
    'shop-d1': [
      { ts: NOW - 1_800_000, user: 'owner@shop.co', action: 'ATTRIBUTES_UPDATED', data: { attributes: { apply_request: { method: 'protection.set' } } }, ok: false },
    ],
  }
  renderApp(tb, '/shop/pond/d1', { layout: 'desk' })
  await user.click(await screen.findByRole('tab', { name: 'ประวัติ' }))

  await waitFor(() => expect(screen.getByText(/สั่ง เปิดปั๊มน้ำ/)).toBeInTheDocument())
  expect(screen.getByText(/ร้านแก้ กันปั๊มเดินแห้ง/)).toBeInTheDocument()
  expect(screen.getByText(/น้ำร้อน/)).toBeInTheDocument()
  expect(screen.getByText(/ค่า pH/)).toBeInTheDocument()
  cleanup()

  // Failed audit keeps alarms and warns
  const errTb = setup()
  errTb.alarms = { d1: [alarm({})] }
  errTb.auditLog = async () => {
    throw new Error('403')
  }
  renderApp(errTb, '/shop/pond/d1', { layout: 'desk' })
  await user.click(await screen.findByRole('tab', { name: 'ประวัติ' }))
  expect(await screen.findByText('อ่านบันทึกการสั่งงานไม่ได้')).toBeInTheDocument()
  expect(screen.getByText(/น้ำร้อน/)).toBeInTheDocument()
})

test('guard opens as Drawer on desk and full route on phone, saves 6 values via SHOP_METHOD.protection', async () => {
  const user = userEvent.setup()
  const tb = setup()
  renderApp(tb, '/shop/pond/d1/guard', { layout: 'desk' })

  const dlg = await screen.findByRole('dialog', { name: 'กันปั๊มเดินแห้ง' })
  expect(screen.getByRole('heading', { level: 1, name: 'บ่อหน้าบ้าน' })).toBeInTheDocument()

  const saveBtn = within(dlg).getByRole('button', { name: 'บันทึกลงบอร์ด' })
  expect(saveBtn).toBeDisabled()

  await user.click(within(dlg).getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }))
  await user.click(within(dlg).getByRole('button', { name: 'ลดรอแล้วลองใหม่' }))
  await user.click(within(dlg).getByRole('switch', { name: 'เว้นนานขึ้นทุกครั้งที่ลอง' }))
  await user.click(saveBtn)

  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect(tb.shopCalls[0]).toEqual({
    deviceId: 'd1',
    method: 'protection.set',
    params: { pump: { enabled: true, prime_sec: 16, dry_trip_sec: 10, retry_wait_min: 4, retry_backoff: false, max_retries: 3 } },
  })
  expect(await screen.findByText('บอร์ดใช้ค่าใหม่แล้ว')).toBeInTheDocument()
  cleanup()

  // Phone: full page (no Drawer dialog)
  renderApp(setup(), '/shop/pond/d1/guard', { layout: 'phone' })
  await screen.findByRole('heading', { level: 1, name: 'กันปั๊มเดินแห้ง' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeDisabled()
})

test('turning guard off opens confirm Dialog and shows warning when disabled', async () => {
  const user = userEvent.setup()
  const tb = setup()
  renderApp(tb, '/shop/pond/d1/guard', { layout: 'phone' })

  const sw = await screen.findByRole('switch', { name: 'เปิดการกันปั๊มเดินแห้ง' })
  await user.click(sw)
  const dlg = await screen.findByRole('dialog', { name: 'ปิดการกันปั๊มเดินแห้งไหม?' })
  expect(within(dlg).getByText(phrase('ถ้าน้ำไม่ไหล ปั๊มจะเดินแห้งจนไหม้ได้ ใช้เฉพาะตอนซ่อม'))).toBeInTheDocument()

  await user.click(within(dlg).getByRole('button', { name: 'ไม่ปิด' }))
  expect(sw).toBeChecked()

  await user.click(sw)
  await user.click(within(await screen.findByRole('dialog', { name: 'ปิดการกันปั๊มเดินแห้งไหม?' })).getByRole('button', { name: 'ปิดการกัน' }))
  expect(sw).not.toBeChecked()
  expect(screen.getByText(phrase('ปิดอยู่ · ถ้าน้ำไม่ไหล ปั๊มจะเดินแห้งจนไหม้ได้ ใช้เฉพาะตอนซ่อม'))).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))
  await waitFor(() => expect(tb.shopCalls[0].params).toMatchObject({ pump: { enabled: false } }))
})

test('guard measurement polls protection.measure.get, uses suggestion, and blocks when locked/offline', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const tb = setup()
  let started = false
  let pollAfterStart = 0
  tb.onRpc('protection.measure.get', () => {
    if (!started) return { ok: true, reply: { state: 'idle' } }
    pollAfterStart++
    return { ok: true, reply: { state: 'done', elapsed_ms: 14_000, suggested_prime_sec: 20 } }
  })
  tb.onShop('protection.measure.set', () => {
    started = true
    return { ok: true, reply: { state: 'running', elapsed_ms: 1000 } }
  })

  renderApp(tb, '/shop/pond/d1/guard', { layout: 'phone' })
  const startBtn = await screen.findByRole('button', { name: 'เริ่มวัด' })
  await user.click(startBtn)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20)
  })
  expect(screen.getByText(/กำลังวัด 1 วินาที/)).toBeInTheDocument()
  expect(tb.shopCalls.at(-1)).toMatchObject({ method: 'protection.measure.set', params: { action: 'start' } })

  await act(async () => {
    await vi.advanceTimersByTimeAsync(2100)
    await vi.advanceTimersByTimeAsync(50)
  })
  expect(pollAfterStart).toBeGreaterThanOrEqual(1)
  expect(screen.getByText(/น้ำขึ้นถึงปั๊มใน 14 วินาที/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'ใช้ค่าแนะนำ' }))
  expect(screen.getByText('20 วินาที')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeEnabled()
  cleanup()
  vi.useRealTimers()

  // Locked blocks measure
  renderApp(setup({ telemetry: { dry_run_state: 'locked', dry_run_trips: 3 } }), '/shop/pond/d1/guard', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: 'เริ่มวัด' })).toBeDisabled()
  expect(screen.getByText(phrase('ปั๊มถูกล็อกจากการกันเดินแห้ง ปลดล็อกปั๊มก่อนจึงวัดได้'))).toBeInTheDocument()
  await act(async () => {
    await Promise.resolve()
  })
  cleanup()

  // Offline disables save & measure
  renderApp(setup({ active: false }), '/shop/pond/d1/guard', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: 'เริ่มวัด' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeDisabled()
})

test('guard handles no limits, clamped warning, and unknown_result vs board_offline errors', async () => {
  const { limits: _limits, ...noLimits } = PROTECTION
  renderApp(setup({ client: { cfg_protection: noLimits } }), '/shop/pond/d1/guard', { layout: 'phone' })
  expect(await screen.findByText(phrase('บอร์ดรุ่นนี้ไม่บอกขีดปลอดภัย อัปเดตบอร์ดก่อนแก้ค่า'))).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeNull()
  cleanup()

  const tb = setup({ client: { cfg_protection: { ...PROTECTION, config_source: 'clamped' } } })
  tb.onShop('protection.set', { ok: false, error: 'unknown_result', reply: null })
  const user = userEvent.setup()
  renderApp(tb, '/shop/pond/d1/guard', { layout: 'phone' })
  expect(await screen.findByText(/ค่าบางตัวในบอร์ดเคยตั้งไว้นอกขีดปลอดภัย/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }))
  await user.click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))
  const err = await screen.findByText(/ยังไม่รู้ผลจากบอร์ด/)
  expect(err.textContent).not.toContain('ยังไม่ได้บันทึก')
  cleanup()

  const tbOff = setup()
  tbOff.onShop('protection.set', { ok: false, error: 'board_offline', reply: null })
  renderApp(tbOff, '/shop/pond/d1/guard', { layout: 'phone' })
  await user.click(await screen.findByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }))
  await user.click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))
  expect(await screen.findByText(/ยังไม่ได้บันทึก/)).toBeInTheDocument()
})

test('cooling panel renders SVG CoolingCurveChart, adds/edits/removes points, validates order, and saves via SHOP_METHOD.cooling', async () => {
  const user = userEvent.setup()
  const tb = setup()
  renderApp(tb, '/shop/pond/d1/cooling', { layout: 'desk' })

  const dlg = await screen.findByRole('dialog', { name: 'กราฟความเย็น' })
  expect(within(dlg).getByRole('img', { name: /กราฟความเย็น/ })).toBeInTheDocument()
  expect(within(dlg).getByText('24°')).toBeInTheDocument()
  expect(within(dlg).getByText('32°')).toBeInTheDocument()
  expect(within(dlg).getByText('ล่างสุด 0%')).toBeInTheDocument()
  expect(within(dlg).getByText('บนสุด 100%')).toBeInTheDocument()

  // Edit untouched point 1 power (+10%) while preserving point 2 mv (4950) & polarity
  await user.click(within(dlg).getByRole('button', { name: 'เพิ่มแรงจุดที่ 1' }))
  await user.click(within(dlg).getByRole('button', { name: 'บันทึกลงบอร์ด' }))
  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect(tb.shopCalls[0]).toEqual({
    deviceId: 'd1',
    method: 'cooling.config.set',
    params: {
      points: [
        { temp_c_x10: 260, output_mv: 1000 },
        { temp_c_x10: 270, output_mv: 4950 },
        { temp_c_x10: 280, output_mv: 10000 },
      ],
      curve_type: 'linear',
      auto_enable: true,
      test_timeout_sec: 60,
      cooling_relay_polarity: 'active_low',
      min_off_sec: 180,
      mode: 'auto',
    },
  })

  // Add point & remove point
  await user.click(within(dlg).getByRole('button', { name: 'เพิ่มจุด' }))
  expect(within(dlg).getAllByRole('button', { name: /^ลบจุด/ })).toHaveLength(4)
  await user.click(within(dlg).getByRole('button', { name: 'ลบจุด 1' }))
  expect(within(dlg).getAllByRole('button', { name: /^ลบจุด/ })).toHaveLength(3)

  // Non-increasing temp triggers validation error and disables save
  const upT1 = within(dlg).getByRole('button', { name: 'เพิ่มอุณหภูมิจุดที่ 1' })
  await user.click(upT1)
  await user.click(upT1)
  expect(within(dlg).getByText('อุณหภูมิต้องเพิ่มขึ้นทีละจุด')).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeDisabled()
})

test('cooling panel shows read-only curve when board has no limits and disables save when offline', async () => {
  const { limits: _limits, ...older } = COOLING
  renderApp(setup({ client: { cfg_cooling: older } }), '/shop/pond/d1/cooling', { layout: 'phone' })
  expect(await screen.findByText(/อัปเดตบอร์ดก่อนแก้ค่า/)).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /กราฟความเย็น/ })).toBeInTheDocument()
  expect(screen.getByText('4.95 V')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeNull()
  cleanup()

  renderApp(setup({ active: false }), '/shop/pond/d1/cooling', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeDisabled()
})

test('a stepper stops at the board limit and minimum cooling points cannot be removed', async () => {
  const user = userEvent.setup()
  renderApp(setup({ client: { cfg_protection: { ...PROTECTION, pump: { ...PROTECTION.pump, max_retries: 5 } } } }), '/shop/pond/d1/guard', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: 'เพิ่มลองใหม่สูงสุด' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'ลดลองใหม่สูงสุด' }))
  expect(screen.getByText('4 ครั้ง')).toBeInTheDocument()
  cleanup()

  renderApp(setup({ client: { cfg_cooling: { ...COOLING, points: COOLING.points.slice(0, 2) } } }), '/shop/pond/d1/cooling', { layout: 'phone' })
  await screen.findByRole('img', { name: /กราฟความเย็น/ })
  expect(screen.queryByRole('button', { name: /^ลบจุด/ })).toBeNull()
})

test('after a save the board reports a clamped value: guard follows the board and clears dirty', async () => {
  const user = userEvent.setup()
  const tb = setup()
  renderApp(tb, '/shop/pond/d1/guard', { layout: 'desk' })
  const dlg = await screen.findByRole('dialog', { name: 'กันปั๊มเดินแห้ง' })

  await user.click(within(dlg).getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }))
  await user.click(within(dlg).getByRole('button', { name: 'บันทึกลงบอร์ด' }))
  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect(await screen.findByText('บอร์ดใช้ค่าใหม่แล้ว')).toBeInTheDocument()
  expect(within(dlg).getByText('16 วินาที')).toBeInTheDocument()

  act(() => tb.push('d1', makeSnapshot({ client: { cfg_protection: { ...PROTECTION, pump: { ...PROTECTION.pump, prime_sec: 18 } } } }, Date.now())))
  expect(await within(dlg).findByText('18 วินาที')).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeDisabled()
})

test('a change the board reports on guard wins even over a local draft', async () => {
  const user = userEvent.setup()
  const tb = setup()
  renderApp(tb, '/shop/pond/d1/guard', { layout: 'desk' })
  const dlg = await screen.findByRole('dialog', { name: 'กันปั๊มเดินแห้ง' })

  act(() => tb.push('d1', makeSnapshot({ client: { cfg_protection: { ...PROTECTION, pump: { ...PROTECTION.pump, prime_sec: 25 } } } }, Date.now())))
  expect(await within(dlg).findByText('25 วินาที')).toBeInTheDocument()

  await user.click(within(dlg).getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }))
  expect(within(dlg).getByText('26 วินาที')).toBeInTheDocument()

  act(() => tb.push('d1', makeSnapshot({ client: { cfg_protection: { ...PROTECTION, pump: { ...PROTECTION.pump, prime_sec: 40 } } } }, Date.now())))
  expect(await within(dlg).findByText('40 วินาที')).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeDisabled()
})

test('the cooling panel follows the board after a save and a later push', async () => {
  const user = userEvent.setup()
  const tb = setup()
  renderApp(tb, '/shop/pond/d1/cooling', { layout: 'desk' })
  const dlg = await screen.findByRole('dialog', { name: 'กราฟความเย็น' })

  await user.click(within(dlg).getByRole('button', { name: 'เพิ่มแรงจุดที่ 1' }))
  await user.click(within(dlg).getByRole('button', { name: 'บันทึกลงบอร์ด' }))
  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect(await screen.findByText('บอร์ดใช้ค่าใหม่แล้ว')).toBeInTheDocument()

  const pts = (mv: number) => COOLING.points.map((p, i) => (i === 0 ? { ...p, output_mv: mv } : p))
  act(() => tb.push('d1', makeSnapshot({ client: { cfg_cooling: { ...COOLING, points: pts(2000) } } }, Date.now())))
  expect(await within(dlg).findByText('20%')).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeDisabled()
})

test('one failed read of measurement keeps the last known state, and offline disables stop', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const tb = setup()
  let started = false
  let failedReads = 0
  tb.onRpc('protection.measure.get', () => {
    if (!started) return { ok: true, reply: { state: 'idle' } }
    failedReads++
    return { ok: false, error: 'network', reply: null }
  })
  tb.onShop('protection.measure.set', () => {
    started = true
    return { ok: true, reply: { state: 'running', elapsed_ms: 1000 } }
  })

  renderApp(tb, '/shop/pond/d1/guard', { layout: 'phone' })
  const startBtn = await screen.findByRole('button', { name: 'เริ่มวัด' })
  await user.click(startBtn)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20)
  })
  expect(screen.getByRole('button', { name: 'หยุดวัด' })).toBeInTheDocument()

  await act(async () => {
    await vi.advanceTimersByTimeAsync(2100)
    await vi.advanceTimersByTimeAsync(50)
  })
  expect(failedReads).toBeGreaterThanOrEqual(1)
  expect(screen.getByRole('button', { name: 'หยุดวัด' })).toBeEnabled()
  expect(screen.queryByRole('button', { name: 'เริ่มวัด' })).toBeNull()

  // Going offline disables stop button while measurement state is running
  act(() => tb.push('d1', makeSnapshot({ server: { active: false } }, Date.now())))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20)
  })
  expect(screen.getByRole('button', { name: 'หยุดวัด' })).toBeDisabled()
  cleanup()
  vi.useRealTimers()
})

test('measurement no_flow and ceiling warning edge cases show diagnostic notes without suggestion button', async () => {
  const tbNoFlow = setup()
  tbNoFlow.onRpc('protection.measure.get', { ok: true, reply: { state: 'no_flow', elapsed_ms: 60_000 } })
  renderApp(tbNoFlow, '/shop/pond/d1/guard', { layout: 'phone' })
  expect(await screen.findByText(phrase('ไม่เห็นน้ำไหลเลยระหว่างวัด ตรวจท่อและปั๊ม'))).toBeInTheDocument()
  cleanup()

  const tbCeiling = setup()
  tbCeiling.onRpc('protection.measure.get', { ok: true, reply: { state: 'done', elapsed_ms: 119_000, suggested_prime_sec: 120 } })
  renderApp(tbCeiling, '/shop/pond/d1/guard', { layout: 'phone' })
  expect(await screen.findByText(phrase('น้ำเข้าท่อช้าเกินไป ให้ตรวจท่อและปั๊ม'))).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'ใช้ค่าแนะนำ' })).toBeNull()
})

test('missing cfg_protection and cfg_cooling show empty states with no default form or save button', async () => {
  renderApp(setup({ client: { cfg_protection: undefined, cfg_cooling: undefined } }), '/shop/pond/d1/guard', { layout: 'phone' })
  expect(await screen.findByText('ยังไม่ได้ค่าจากบอร์ด')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeNull()
  cleanup()

  renderApp(setup({ client: { cfg_protection: undefined, cfg_cooling: undefined } }), '/shop/pond/d1/cooling', { layout: 'phone' })
  expect(await screen.findByText('ยังไม่ได้ค่าจากบอร์ด')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeNull()
})

test('a pond without a shop asset shows device history and alarms without error', async () => {
  const user = userEvent.setup()
  const tb = setup()
  tb.shopAssetIds.d1 = null
  tb.alarms = { d1: [alarm({})] }
  tb.audit = { d1: [{ ts: NOW - 600_000, user: 'tech@shop.co', action: 'RPC_CALL', data: { method: 'pump.start' }, ok: true }] }
  renderApp(tb, '/shop/pond/d1', { layout: 'desk' })
  await user.click(await screen.findByRole('tab', { name: 'ประวัติ' }))

  expect(await screen.findByText(/สั่ง เปิดปั๊มน้ำ/)).toBeInTheDocument()
  expect(screen.getByText(/น้ำร้อน/)).toBeInTheDocument()
  expect(screen.queryByText('อ่านบันทึกการสั่งงานไม่ได้')).toBeNull()
})

test('shop pond overview, guard, and cooling pass axe with 0 violations on phone, narrow, and desk', async () => {
  for (const layout of ['phone', 'narrow', 'desk'] as const) {
    const r = renderApp(setup({ telemetry: { dry_run_state: 'locked', dry_run_trips: 3 } }), '/shop/pond/d1', { layout })
    await screen.findByRole('tablist', { name: 'ส่วนของบ่อ' })
    expect(await axe(r.container)).toHaveNoViolations()
    r.unmount()
  }

  for (const path of ['/shop/pond/d1/guard', '/shop/pond/d1/cooling']) {
    const r = renderApp(setup(), path, { layout: 'desk' })
    await screen.findByRole('dialog')
    expect(await axe(r.container)).toHaveNoViolations()
    r.unmount()
  }
})

test('shop pond overview manages customer access: assign free pond, move to another customer, and unassign', async () => {
  // 1. Free pond on phone: assigns immediately without confirm dialog
  const tbFree = setup()
  tbFree.devices = [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน', customerId: null, customerTitle: null, firmwareId: null, createdTime: 1 }]
  tbFree.customers = [
    { id: 'c1', title: 'คุณสมชาย', phone: '081-234-5678', email: null },
    { id: 'c2', title: 'โรงแรมริมน้ำ', phone: null, email: null },
  ]
  const r1 = renderApp(tbFree, '/shop/pond/d1', { layout: 'phone' })
  await userEvent.click(await screen.findByRole('button', { name: /สิทธิ์เข้าถึงบ่อ/ }))
  const sheet = await screen.findByRole('dialog', { name: 'สิทธิ์เข้าถึงบ่อ · บ่อหน้าบ้าน' })
  expect(within(sheet).getByText(phrase('ยังไม่มีลูกค้า (บ่อว่าง)'))).toBeInTheDocument()
  await userEvent.click(within(sheet).getByRole('radio', { name: /คุณสมชาย/ }))
  await userEvent.click(within(sheet).getByRole('button', { name: 'บันทึกสิทธิ์' }))
  await waitFor(() => expect(tbFree.assigned.d1).toBe('c1'))
  r1.unmount()

  // 2. Assigned pond on desk: moving to c2 shows confirm dialog, then unassigning clears customer
  const tbAssigned = setup()
  tbAssigned.customers = [
    { id: 'c1', title: 'คุณสมชาย', phone: '081-234-5678', email: null },
    { id: 'c2', title: 'โรงแรมริมน้ำ', phone: null, email: null },
  ]
  const r2 = renderApp(tbAssigned, '/shop/pond/d1', { layout: 'desk' })
  await userEvent.click(await screen.findByRole('button', { name: 'จัดการสิทธิ์' }))
  const drawer = await screen.findByRole('dialog', { name: 'สิทธิ์เข้าถึงบ่อ · บ่อหน้าบ้าน' })
  expect(await axe(r2.container)).toHaveNoViolations()
  await userEvent.click(within(drawer).getByRole('radio', { name: /โรงแรมริมน้ำ/ }))
  expect(within(drawer).getByRole('alert')).toHaveTextContent(/จะถูกตัด/)
  await userEvent.click(within(drawer).getByRole('button', { name: 'บันทึกสิทธิ์' }))
  const confirmMove = await screen.findByRole('dialog', { name: /ย้ายสิทธิ์บ่อ บ่อหน้าบ้าน ออกจาก คุณสมชาย/ })
  expect(confirmMove.querySelector('.micon')).toHaveClass('t-bad')
  expect(within(confirmMove).getByText(/จะถูกตัดสิทธิ์/)).toBeInTheDocument()
  const confirmMoveBtn = within(confirmMove).getByRole('button', { name: 'ยืนยันย้ายสิทธิ์บ่อ' })
  expect(confirmMoveBtn).toHaveClass('btnr')
  await userEvent.click(confirmMoveBtn)
  await waitFor(() => expect(tbAssigned.assigned.d1).toBe('c2'))

  await userEvent.click(await screen.findByRole('button', { name: 'จัดการสิทธิ์' }))
  const drawer2 = await screen.findByRole('dialog', { name: 'สิทธิ์เข้าถึงบ่อ · บ่อหน้าบ้าน' })
  await userEvent.click(within(drawer2).getByRole('radio', { name: /ไม่มีลูกค้า/ }))
  expect(within(drawer2).getByRole('alert')).toHaveTextContent(/ตัดสิทธิ์/)
  await userEvent.click(within(drawer2).getByRole('button', { name: 'บันทึกสิทธิ์' }))
  const confirmUnassign = await screen.findByRole('dialog', { name: /ถอดบ่อ บ่อหน้าบ้าน ออกจาก โรงแรมริมน้ำ/ })
  expect(confirmUnassign.querySelector('.micon')).toHaveClass('t-bad')
  const confirmUnassignBtn = within(confirmUnassign).getByRole('button', { name: 'ยืนยันถอดบ่อ' })
  expect(confirmUnassignBtn).toHaveClass('btnr')
  await userEvent.click(confirmUnassignBtn)
  await waitFor(() => expect(tbAssigned.unassignedDevices).toContain('d1'))
  r2.unmount()
})

test('mobile back button on /shop/pond/:id returns to /shop or state.backTo, and child pages return to ?tab=tech keeping origin state', async () => {
  const user = userEvent.setup()
  const tb = setup()
  const r = renderApp(tb, '/shop/pond/d1', { layout: 'phone' })

  await screen.findByRole('heading', { level: 1, name: 'บ่อหน้าบ้าน' })
  await user.click(screen.getByRole('button', { name: 'กลับ' }))
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop'))
  r.unmount()

  // Navigate from customer detail -> pond -> guard -> back (to ?tab=tech) -> back (to customer detail)
  const r2 = renderApp(tb, '/shop/customers/c1', { layout: 'phone' })
  await user.click(await screen.findByRole('button', { name: /^บ่อหน้าบ้าน/ }))
  await waitFor(() => expect(r2.router.state.location.pathname).toBe('/shop/pond/d1'))
  await user.click(await screen.findByRole('tab', { name: 'ตั้งค่าจากร้าน' }))
  await waitFor(() => expect(r2.router.state.location.search).toBe('?tab=tech'))
  await user.click(await screen.findByRole('button', { name: /กันปั๊มเดินแห้ง/ }))
  await waitFor(() => expect(r2.router.state.location.pathname).toBe('/shop/pond/d1/guard'))

  await user.click(screen.getByRole('button', { name: 'กลับ' }))
  await waitFor(() => expect(`${r2.router.state.location.pathname}${r2.router.state.location.search}`).toBe('/shop/pond/d1?tab=tech'))
  expect(await screen.findByRole('tab', { name: 'ตั้งค่าจากร้าน' })).toHaveAttribute('aria-selected', 'true')

  await user.click(screen.getByRole('button', { name: 'กลับ' }))
  await waitFor(() => expect(r2.router.state.location.pathname).toBe('/shop/customers/c1'))
  r2.unmount()
})

test('mobile back button on unknown shop pond returns to /shop', async () => {
  const user = userEvent.setup()
  const r = renderApp(setup(), '/shop/pond/zzz', { layout: 'phone' })
  await screen.findByText('ไม่พบบ่อนี้ในบัญชี')
  await user.click(screen.getByRole('button', { name: 'กลับ' }))
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop'))
})

test('shop pond replaces preview link with impersonation button on desk and phone when customer is activated', async () => {
  const tbDesk = setup()
  tbDesk.users.c1 = [{ id: 'u1', email: 'somchai@gmail.com', firstName: 'สมชาย', authority: 'CUSTOMER_USER', role: null, lastLoginTs: NOW, activated: true }]
  const d = renderApp(tbDesk, '/shop/pond/d1', { layout: 'desk' })
  await userEvent.click(await screen.findByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' }))
  await waitFor(() => expect(d.router.state.location.pathname).toBe('/pond/d1'))
  expect(tbDesk.impersonatedCalls).toEqual([
    { userId: 'u1', meta: { customerId: 'c1', label: 'คุณสมชาย', email: 'somchai@gmail.com', returnTo: '/shop/pond/d1' } },
  ])
  d.unmount()

  const tbPhone = setup()
  tbPhone.users.c1 = [{ id: 'u1', email: 'somchai@gmail.com', firstName: 'สมชาย', authority: 'CUSTOMER_USER', role: null, lastLoginTs: NOW, activated: true }]
  renderApp(tbPhone, '/shop/pond/d1', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: /เข้าใช้งานในนามลูกค้า/ })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /ดูแบบที่ลูกค้าเห็น/ })).toBeNull()
})

test('shop pond shows actionable access states for unassigned, pending invite, no-account customer, and loading users', async () => {
  const user = userEvent.setup()

  // 1. Unassigned pond on desk: primary มอบบ่อให้ลูกค้า opens PondAccessOverlay + secondary ดูแบบที่ลูกค้าเห็น
  const tbFreeDesk = setup()
  tbFreeDesk.devices = [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน', customerId: null, customerTitle: null, firmwareId: null, createdTime: 1 }]
  const rFreeDesk = renderApp(tbFreeDesk, '/shop/pond/d1', { layout: 'desk' })
  await user.click(await screen.findByRole('button', { name: 'มอบบ่อให้ลูกค้า' }))
  expect(await screen.findByRole('dialog', { name: 'สิทธิ์เข้าถึงบ่อ · บ่อหน้าบ้าน' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'ดูแบบที่ลูกค้าเห็น' })).toHaveAttribute('href', '/pond/d1?preview=1')
  expect(await axe(rFreeDesk.container)).toHaveNoViolations()
  rFreeDesk.unmount()

  // 2. Unassigned pond on phone: uses existing สิทธิ์เข้าถึงบ่อ row (no duplicate มอบบ่อให้ลูกค้า row) + preview link
  const tbFreePhone = setup()
  tbFreePhone.devices = [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน', customerId: null, customerTitle: null, firmwareId: null, createdTime: 1 }]
  const rFreePhone = renderApp(tbFreePhone, '/shop/pond/d1', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: /สิทธิ์เข้าถึงบ่อ.*ยังไม่มีลูกค้า/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /มอบบ่อให้ลูกค้า/ })).toBeNull()
  expect(screen.getByRole('link', { name: /ดูแบบที่ลูกค้าเห็น/ })).toHaveAttribute('href', '/pond/d1?preview=1')
  expect(screen.getByText(phrase('ยังไม่ได้มอบให้ลูกค้า — ตั้งค่าบ่อในหน้าร้านได้ หรือมอบบ่อเพื่อให้ลูกค้าเข้าใช้'))).toBeInTheDocument()
  expect(await axe(rFreePhone.container)).toHaveNoViolations()
  rFreePhone.unmount()

  // 3. Assigned customer with pending activation: คัดลอกลิงก์เชิญ + ดูแบบที่ลูกค้าเห็น + clipboard-blocked recovery
  const origClipboard = navigator.clipboard
  const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  try {
    const tbPending = setup()
    tbPending.users.c1 = [{ id: 'u1', email: 'somchai@gmail.com', firstName: 'สมชาย', authority: 'CUSTOMER_USER', role: null, lastLoginTs: null, activated: false }]
    tbPending.activationLinkInfo = async () => ({ url: 'https://tb.local/activate?t=abc', ttlMs: 86_400_000 })
    const rPending = renderApp(tbPending, '/shop/pond/d1', { layout: 'phone' })
    await user.click(await screen.findByRole('button', { name: /คัดลอกลิงก์เชิญ/ }))
    expect(await screen.findByText(phrase('เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ กดปุ่มด้านล่างเพื่อคัดลอกอีกครั้ง'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'กดคัดลอกอีกครั้ง คุณสมชาย' }))
    expect(await screen.findByText(phrase('คัดลอกลิงก์เชิญแล้ว · ใช้ได้ 24 ชั่วโมง'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ดูแบบที่ลูกค้าเห็น/ })).toHaveAttribute('href', '/pond/d1?preview=1')
    expect(screen.getByText(phrase('รอลูกค้าเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้'))).toBeInTheDocument()
    rPending.unmount()
  } finally {
    Object.defineProperty(navigator, 'clipboard', { value: origClipboard, configurable: true })
  }

  // 4. Assigned customer with pending user that turns out already active: refetches customer users -> impersonation button appears
  const tbNowActive = setup()
  let active = false
  tbNowActive.customerUsers = async () => [
    { id: 'u1', email: 'somchai@gmail.com', firstName: 'สมชาย', authority: 'CUSTOMER_USER', role: null, lastLoginTs: active ? NOW : null, activated: active },
  ]
  tbNowActive.activationLinkInfo = async () => {
    active = true
    throw new HttpError(400, { message: 'User is already active' })
  }
  const rActive = renderApp(tbNowActive, '/shop/pond/d1', { layout: 'desk' })
  await user.click(await screen.findByRole('button', { name: 'คัดลอกลิงก์เชิญ' }))
  expect(await screen.findByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' })).toBeInTheDocument()
  rActive.unmount()

  // 5. Assigned customer with 0 accounts: เปิดหน้าลูกค้า -> /shop/customers/c1 + ดูแบบที่ลูกค้าเห็น
  const tbNoUser = setup()
  tbNoUser.users.c1 = []
  const rNoUser = renderApp(tbNoUser, '/shop/pond/d1', { layout: 'desk' })
  expect(await screen.findByRole('link', { name: 'เปิดหน้าลูกค้า' })).toHaveAttribute('href', '/shop/customers/c1')
  expect(screen.getByRole('link', { name: 'ดูแบบที่ลูกค้าเห็น' })).toHaveAttribute('href', '/pond/d1?preview=1')
  rNoUser.unmount()

  // 6. Loading users keeps disabled เข้าใช้งานในนามลูกค้า and hides preview link
  const tbLoading = setup()
  tbLoading.customerUsers = () => new Promise(() => {})
  renderApp(tbLoading, '/shop/pond/d1', { layout: 'desk' })
  const loadingBtn = await screen.findByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' })
  expect(loadingBtn).toBeDisabled()
  expect(screen.queryByRole('link', { name: /ดูแบบที่ลูกค้าเห็น/ })).toBeNull()
})

test('shop pond shows toast and stays on page when impersonation fails', async () => {
  const tb = setup()
  tb.users.c1 = [{ id: 'u1', email: 'somchai@gmail.com', firstName: 'สมชาย', authority: 'CUSTOMER_USER', role: null, lastLoginTs: NOW, activated: true }]
  tb.impersonateError = new HttpError(403, { message: 'denied' })
  const { router } = renderApp(tb, '/shop/pond/d1', { layout: 'desk' })
  await userEvent.click(await screen.findByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' }))
  expect(await screen.findByText(/security\.user_token_access_enabled/)).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/shop/pond/d1')
})

test('shop pond customer setting routes open safe, pump, wash, and wifi as Drawer on desk and full page returning to ?tab=tech on phone', async () => {
  const user = userEvent.setup()
  const cases = [
    { sub: 'safe', title: 'ช่วงปกติของน้ำ', body: 'อุณหภูมิน้ำ' },
    { sub: 'pump', title: 'ตั้งเวลาปั๊ม', body: 'บอร์ดสลับชุดเวลาเองตามลูกลอยในบ่อ' },
    { sub: 'wash', title: 'ตั้งเวลาล้างกรอง', body: 'บอร์ดเปิดรีเลย์ล้างกรองตามเวลานี้' },
    { sub: 'wifi', title: 'Wi‑Fi ของบอร์ด', body: 'HomeWiFi' },
  ] as const

  for (const { sub, title, body } of cases) {
    const desk = renderApp(setup(), `/shop/pond/d1/${sub}`, { layout: 'desk' })
    const dlg = await screen.findByRole('dialog', { name: title })
    expect(within(dlg).getByText(body)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'บ่อหน้าบ้าน' })).toBeInTheDocument()
    desk.unmount()

    const phone = renderApp(setup(), `/shop/pond/d1/${sub}`, { layout: 'phone' })
    await screen.findByRole('heading', { level: 1, name: title })
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'กลับ' }))
    await waitFor(() =>
      expect(`${phone.router.state.location.pathname}${phone.router.state.location.search}`).toBe('/shop/pond/d1?tab=tech'),
    )
    phone.unmount()
  }
})

test('shop pond customer setting routes preserve pondBackTo state when returning to ?tab=tech', async () => {
  const user = userEvent.setup()
  const r = renderApp(setup(), '/shop/customers/c1', { layout: 'phone' })
  await user.click(await screen.findByRole('button', { name: /^บ่อหน้าบ้าน/ }))
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/pond/d1'))
  await r.router.navigate('/shop/pond/d1/pump', { state: { pondBackTo: '/shop/customers/c1' } })
  await screen.findByRole('heading', { level: 1, name: 'ตั้งเวลาปั๊ม' })
  await user.click(screen.getByRole('button', { name: 'กลับ' }))
  await waitFor(() =>
    expect(`${r.router.state.location.pathname}${r.router.state.location.search}`).toBe('/shop/pond/d1?tab=tech'),
  )
  await user.click(screen.getByRole('button', { name: 'กลับ' }))
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/customers/c1'))
})
