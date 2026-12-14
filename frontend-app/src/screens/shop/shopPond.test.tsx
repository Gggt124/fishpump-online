import { act, cleanup, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { TbAlarm } from '@/tb/client'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const NOW = Date.now()

const original = window.matchMedia
function width(wide: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('min-width') ? wide : false,
      media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }),
  })
}
afterEach(() => {
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: original })
  vi.useRealTimers()
})
beforeEach(() => width(true))

const GOOD = { pt100_temp_c: 26.4, water_ph: 7.6, relay1_on: true, pump_phase: 'ON', pump_power_w: 180, chiller_power_w: 620, wifi_rssi_dbm: -55 }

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
  curve_type: 'linear', auto_enable: true, min_off_sec: 180, test_timeout_sec: 60, mode: 'auto', cooling_relay_polarity: 'active_low',
  limits: { min_off_sec_min: 120, min_off_sec_max: 86400, min_points: 2, max_points: 8, max_output_mv: 10000 },
}

interface Opts {
  telemetry?: Record<string, unknown>
  client?: Record<string, unknown>
  active?: boolean
}

function setup(o: Opts = {}): FakeTb {
  const tb = createFakeTb({
    user: OWNER,
    ponds: [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน' }],
    snapshots: {
      d1: makeSnapshot({
        telemetry: { ...GOOD, ...o.telemetry },
        client: {
          tb_link: { device_name: 'fishpump-aa', fw_version: '0.4.0', ota_key_fp: '1fadb59d', ota_key_dev: false },
          wifi: { ssid: 'HomeWiFi', ip: '192.168.1.34', auto: true, profiles: [] },
          cfg_protection: PROTECTION,
          cfg_cooling: COOLING,
          ...o.client,
        },
        server: { active: o.active ?? true },
      }, NOW - 5000),
    },
  })
  tb.devices = [{ id: 'd1', name: 'fishpump-aa', label: null, customerId: 'c1', customerTitle: 'คุณสมชาย', firmwareId: null, createdTime: 1 }]
  tb.customers = [{ id: 'c1', title: 'คุณสมชาย', phone: '081-234-5678', email: null }]
  tb.deviceFw.d1 = { running: '0.4.0', state: null, error: null, stateTs: null, keyFp: '1fadb59d', devKey: false }
  return tb
}

const panel = (name: string) => within(screen.getByRole('region', { name }))
const open = async (tb: FakeTb) => {
  const r = renderApp(tb, '/shop/pond/d1')
  await screen.findByRole('heading', { level: 1, name: 'บ่อหน้าบ้าน' })
  await screen.findByRole('region', { name: 'กันปั๊มเดินแห้ง' })
  return r
}
const alarm = (over: Partial<TbAlarm>): TbAlarm => ({
  id: 'a1', type: 'rule_1', severity: 'MAJOR', acknowledged: false, startTs: NOW - 3_600_000, name: 'น้ำร้อน', ruleId: 1,
  deviceId: 'd1', signal: 'pt100_temp_c', value: 30.1, status: 'ACTIVE', clearTs: null, shopAck: null, ...over,
})

test('shop pond shows the pond, its customer, a call link and the links to the customer view', async () => {
  const tb = setup()
  await open(tb)
  for (const l of screen.getAllByRole('link', { name: 'บ่อทั้งหมด' })) expect(l).toHaveAttribute('href', '/shop/ponds')
  expect(screen.getByText('คุณสมชาย · บอร์ด fishpump-aa')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'โทรหาลูกค้า' })).toHaveAttribute('href', 'tel:0812345678')
  expect(screen.getByRole('link', { name: 'ดูหน้าบ่อแบบที่ลูกค้าเห็น' })).toHaveAttribute('href', '/pond/d1')
  expect(screen.getByRole('link', { name: 'กราฟ' })).toHaveAttribute('href', '/graph')
  expect(screen.getByRole('link', { name: 'ตั้งค่าที่ลูกค้าแก้ได้' })).toHaveAttribute('href', '/settings')
  expect(screen.getByText('26.4°')).toBeInTheDocument()
  expect(screen.getByText('0.80 kW')).toBeInTheDocument()
  expect(screen.getByText('ปั๊ม 180 W · Chiller 620 W')).toBeInTheDocument()
  expect(screen.getByText('ออนไลน์')).toBeInTheDocument()
  expect(screen.getByText('สัญญาณดี · รุ่น 0.4.0')).toBeInTheDocument()
  expect(localStorage.getItem('fp.pond')).toBe('d1')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('a pond that is not in the account says so', async () => {
  renderApp(setup(), '/shop/pond/zzz')
  expect(await screen.findByText('ไม่พบบ่อนี้ในบัญชี')).toBeInTheDocument()
  expect(screen.getAllByRole('link', { name: 'บ่อทั้งหมด' }).length).toBeGreaterThan(1)
})

test('shop pond shows the danger hero with unlock leading to the working screen', async () => {
  await open(setup({ telemetry: { dry_run_state: 'locked', dry_run_trips: 3 } }))
  const hero = await screen.findByRole('alert')
  expect(hero).toHaveClass('hero', 'bad')
  expect(hero).toHaveTextContent('ต้องแก้ตอนนี้: ปั๊มน้ำถูกล็อก')
  expect(within(hero).getByRole('link', { name: 'ปลดล็อกและเปิดปั๊ม' })).toHaveAttribute('href', '/pond/d1/working/unlock')
})

// bench 2026-12-02: the board refuses a measure while dry-run is locked or waiting
// (measure_unavailable "Stop the water pump first"), and the app said the pump was running
test('a locked or waiting pump cannot be measured and the panel says why', async () => {
  for (const [state, text] of [
    ['locked', 'ปั๊มถูกล็อกจากการกันเดินแห้ง ปลดล็อกปั๊มก่อนจึงวัดได้'],
    ['wait', 'ปั๊มกำลังรอลองใหม่หลังเดินแห้ง รอให้ครบเวลาก่อนจึงวัดได้'],
  ]) {
    const tb = setup({ telemetry: { dry_run_state: state, dry_run_trips: 3 } })
    await open(tb)
    const p = panel('กันปั๊มเดินแห้ง')
    expect(p.getByRole('button', { name: 'วัดเวลาน้ำขึ้นใหม่' })).toBeDisabled()
    expect(p.getByText(phrase(text))).toBeInTheDocument()
    expect(tb.shopCalls).toHaveLength(0)
    cleanup()
  }
})

test('an offline board shows the off hero and blocks saving', async () => {
  const user = userEvent.setup()
  await open(setup({ active: false }))
  expect(document.querySelector('.hero.off')).not.toBeNull()
  expect(screen.getAllByText(phrase('ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้')).length).toBeGreaterThan(0)
  await user.click(within(screen.getByRole('group', { name: 'รอน้ำขึ้นหลังเปิดปั๊ม' })).getByRole('button', { name: /เพิ่ม/ }))
  expect(panel('กันปั๊มเดินแห้ง').getByRole('button', { name: 'บันทึก' })).toBeDisabled()
  expect(panel('กันปั๊มเดินแห้ง').getByRole('button', { name: 'วัดเวลาน้ำขึ้นใหม่' })).toBeDisabled()
  expect(panel('กราฟความเย็น').getByRole('button', { name: 'บันทึก' })).toBeDisabled()
})

test('protection save goes through the shop path with all six values', async () => {
  const tb = setup()
  const user = userEvent.setup()
  await open(tb)
  const p = panel('กันปั๊มเดินแห้ง')
  expect(p.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
  expect(p.getByText('ช่างแก้ได้')).toBeInTheDocument()
  expect(p.getByText('ช่วงที่บอร์ดรับ: รอน้ำขึ้น 5–120 วินาที · ตัดปั๊ม 3–30 วินาที')).toBeInTheDocument()
  await user.click(p.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }))
  await user.click(p.getByRole('button', { name: 'ลดรอแล้วลองใหม่' }))
  await user.click(p.getByRole('switch', { name: 'เว้นนานขึ้นทุกครั้งที่ลอง' }))
  await user.click(p.getByRole('button', { name: 'บันทึก' }))
  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect(tb.shopCalls[0]).toEqual({
    deviceId: 'd1',
    method: 'protection.set',
    params: { pump: { enabled: true, prime_sec: 16, dry_trip_sec: 10, retry_wait_min: 4, retry_backoff: false, max_retries: 3 } },
  })
  expect(tb.rpcCalls.filter((c) => c.method === 'protection.set')).toHaveLength(0)
  expect(await screen.findByText('บอร์ดใช้ค่าใหม่แล้ว')).toBeInTheDocument()
})

test('a stepper stops at the board limit', async () => {
  const user = userEvent.setup()
  const tb = setup({ client: { cfg_protection: { ...PROTECTION, pump: { ...PROTECTION.pump, max_retries: 5 } } } })
  await open(tb)
  expect(panel('กันปั๊มเดินแห้ง').getByRole('button', { name: 'เพิ่มลองใหม่สูงสุด' })).toBeDisabled()
  await user.click(panel('กันปั๊มเดินแห้ง').getByRole('button', { name: 'ลดลองใหม่สูงสุด' }))
  expect(panel('กันปั๊มเดินแห้ง').getByText('4 ครั้ง')).toBeInTheDocument()
})

test('turning the guard off asks first', async () => {
  const tb = setup()
  const user = userEvent.setup()
  await open(tb)
  const p = panel('กันปั๊มเดินแห้ง')
  await user.click(p.getByRole('switch', { name: 'เปิดการกันปั๊มเดินแห้ง' }))
  const dialog = await screen.findByRole('dialog', { name: 'ปิดการกันปั๊มเดินแห้งไหม?' })
  expect(within(dialog).getByText(phrase('ถ้าน้ำไม่ไหล ปั๊มจะเดินแห้งจนไหม้ได้ ใช้เฉพาะตอนซ่อม'))).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'ไม่ปิด' }))
  expect(p.getByRole('switch', { name: 'เปิดการกันปั๊มเดินแห้ง' })).toBeChecked()
  expect(p.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
  await user.click(p.getByRole('switch', { name: 'เปิดการกันปั๊มเดินแห้ง' }))
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ปิดการกัน' }))
  expect(p.getByRole('switch', { name: 'เปิดการกันปั๊มเดินแห้ง' })).not.toBeChecked()
  await user.click(p.getByRole('button', { name: 'บันทึก' }))
  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect(tb.shopCalls[0].params).toMatchObject({ pump: { enabled: false } })
})

test('a clamped board shows the warning above the editor', async () => {
  await open(setup({ client: { cfg_protection: { ...PROTECTION, config_source: 'clamped' } } }))
  const warn = screen.getByText(/ค่าบางตัวในบอร์ดเคยตั้งไว้นอกขีดปลอดภัย/)
  const stepper = screen.getByRole('group', { name: 'รอน้ำขึ้นหลังเปิดปั๊ม' })
  expect(warn.compareDocumentPosition(stepper) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('a board that sends no limits is read only and says to update it', async () => {
  const { limits: _limits, ...noLimits } = PROTECTION
  await open(setup({ client: { cfg_protection: noLimits } }))
  const p = panel('กันปั๊มเดินแห้ง')
  expect(p.getByText(phrase('บอร์ดรุ่นนี้ไม่บอกขีดปลอดภัย อัปเดตบอร์ดก่อนแก้ค่า'))).toBeInTheDocument()
  expect(p.queryByRole('button', { name: 'บันทึก' })).toBeNull()
  expect(p.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' })).toBeDisabled()
  expect(p.getByRole('switch', { name: 'เปิดการกันปั๊มเดินแห้ง' })).toBeDisabled()
})

test('an older board with a stored curve but no limits shows the curve read only', async () => {
  const { limits: _limits, ...older } = COOLING
  await open(setup({ client: { cfg_cooling: older } }))
  const c = panel('กราฟความเย็น')
  expect(await c.findByText('อัปเดตบอร์ดก่อนแก้ค่า', { exact: false })).toBeInTheDocument()
  expect(c.queryByText('ยังไม่ได้ค่าจากบอร์ด')).toBeNull()
  expect(c.getByText('26.0°')).toBeInTheDocument()
  expect(c.getByText('4.95 V')).toBeInTheDocument()
  expect(c.queryByRole('button', { name: 'บันทึก' })).toBeNull()
  expect(c.queryByRole('button', { name: 'เพิ่มจุด' })).toBeNull()
})

test('a board without protection or cooling values says so and fills no default', async () => {
  await open(setup({ client: { cfg_protection: undefined, cfg_cooling: undefined } }))
  expect(panel('กันปั๊มเดินแห้ง').getByText('ยังไม่ได้ค่าจากบอร์ด')).toBeInTheDocument()
  expect(panel('กราฟความเย็น').getByText('ยังไม่ได้ค่าจากบอร์ด')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'บันทึก' })).toBeNull()
})

test('measuring fills the suggestion only when the user takes it', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const tb = setup()
  let reads = 0
  tb.onRpc('protection.measure.get', () => ({
    ok: true, reply: reads++ === 0 ? { state: 'idle' } : { state: 'done', elapsed_ms: 14_000, suggested_prime_sec: 20 },
  }))
  tb.onShop('protection.measure.set', { ok: true, reply: { state: 'running', elapsed_ms: 1000 } })
  await open(tb)
  const p = panel('กันปั๊มเดินแห้ง')
  await user.click(p.getByRole('button', { name: 'วัดเวลาน้ำขึ้นใหม่' }))
  expect(await p.findByText(phrase('กำลังวัด 1 วินาที'))).toBeInTheDocument()
  expect(tb.shopCalls.at(-1)).toMatchObject({ method: 'protection.measure.set', params: { action: 'start' } })
  expect(p.getByRole('button', { name: 'หยุดวัด' })).toBeInTheDocument()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2100)
  })
  expect(await p.findByText(phrase('วัดจริงล่าสุด: น้ำขึ้นถึงปั๊มใน 14 วินาที ค่าแนะนำคือ 20 วินาที'))).toBeInTheDocument()
  expect(p.getByText('15 วินาที')).toBeInTheDocument()
  expect(p.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
  await user.click(p.getByRole('button', { name: 'ใช้ค่าแนะนำ' }))
  expect(p.getByText('20 วินาที', { selector: '[data-value="20"]' })).toBeInTheDocument()
  expect(p.getByRole('button', { name: 'บันทึก' })).toBeEnabled()
  expect(tb.shopCalls).toHaveLength(1)
})

test('a measurement that finds no water says to check the pipe and pump', async () => {
  const tb = setup()
  tb.onRpc('protection.measure.get', { ok: true, reply: { state: 'no_flow', elapsed_ms: 60_000 } })
  await open(tb)
  expect(await panel('กันปั๊มเดินแห้ง').findByText(phrase('ไม่เห็นน้ำไหลเลยระหว่างวัด ตรวจท่อและปั๊ม'))).toBeInTheDocument()
})

test('a suggestion at the ceiling tells to check the pipe', async () => {
  const tb = setup()
  tb.onRpc('protection.measure.get', { ok: true, reply: { state: 'done', elapsed_ms: 119_000, suggested_prime_sec: 120 } })
  await open(tb)
  const p = panel('กันปั๊มเดินแห้ง')
  expect(await p.findByText(phrase('น้ำเข้าท่อช้าเกินไป ให้ตรวจท่อและปั๊ม'))).toBeInTheDocument()
  expect(p.queryByRole('button', { name: 'ใช้ค่าแนะนำ' })).toBeNull()
})

test('a curve that does not rise cannot be saved and says why', async () => {
  const user = userEvent.setup()
  await open(setup())
  const c = panel('กราฟความเย็น')
  const up = c.getByRole('button', { name: 'เพิ่มอุณหภูมิจุดที่ 1' })
  await user.click(up)
  await user.click(up)
  expect(c.getByText('อุณหภูมิต้องเพิ่มขึ้นทีละจุด')).toBeInTheDocument()
  expect(c.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
})

test('cooling save keeps the stored polarity and the stored millivolts of untouched points', async () => {
  const tb = setup()
  const user = userEvent.setup()
  await open(tb)
  const c = panel('กราฟความเย็น')
  expect(c.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
  await user.click(c.getByRole('button', { name: 'เพิ่มแรงจุดที่ 1' }))
  await user.click(c.getByRole('button', { name: 'บันทึก' }))
  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect(tb.shopCalls[0]).toEqual({
    deviceId: 'd1',
    method: 'cooling.config.set',
    params: {
      points: [{ temp_c_x10: 260, output_mv: 1000 }, { temp_c_x10: 270, output_mv: 4950 }, { temp_c_x10: 280, output_mv: 10000 }],
      curve_type: 'linear', auto_enable: true, test_timeout_sec: 60, cooling_relay_polarity: 'active_low', min_off_sec: 180, mode: 'auto',
    },
  })
})

test('cooling points can be added to the end', async () => {
  const user = userEvent.setup()
  const tb = setup()
  await open(tb)
  const c = panel('กราฟความเย็น')
  await user.click(c.getByRole('button', { name: 'เพิ่มจุด' }))
  expect(c.getAllByRole('button', { name: /^ลบจุด/ })).toHaveLength(4)
  await user.click(c.getByRole('button', { name: 'บันทึก' }))
  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect((tb.shopCalls[0].params as { points: unknown[] }).points.at(-1)).toEqual({ temp_c_x10: 290, output_mv: 10000 })
})

test('at the minimum number of points nothing can be removed', async () => {
  await open(setup({ client: { cfg_cooling: { ...COOLING, points: COOLING.points.slice(0, 2) } } }))
  expect(panel('กราฟความเย็น').queryByRole('button', { name: /^ลบจุด/ })).toBeNull()
})

test('unknown_result after a save says the result is not known', async () => {
  const tb = setup()
  tb.onShop('protection.set', { ok: false, error: 'unknown_result', reply: null })
  const user = userEvent.setup()
  await open(tb)
  const p = panel('กันปั๊มเดินแห้ง')
  await user.click(p.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }))
  await user.click(p.getByRole('button', { name: 'บันทึก' }))
  const msg = await p.findByText(/ยังไม่รู้ผลจากบอร์ด/)
  expect(msg.textContent).not.toContain('ยังไม่ได้บันทึก')
  expect(tb.shopCalls).toHaveLength(1)
})

test('a refused save says it was not saved', async () => {
  const tb = setup()
  tb.onShop('protection.set', { ok: false, error: 'board_offline', reply: null })
  const user = userEvent.setup()
  await open(tb)
  const p = panel('กันปั๊มเดินแห้ง')
  await user.click(p.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }))
  await user.click(p.getByRole('button', { name: 'บันทึก' }))
  expect(await p.findByText(/ยังไม่ได้บันทึก/)).toBeInTheDocument()
})

test('the board panel shows name, version, key, Wi-Fi and the on-site note', async () => {
  await open(setup())
  const b = panel('บอร์ด')
  expect(b.getByText('fishpump-aa')).toBeInTheDocument()
  expect(b.getByText('0.4.0')).toBeInTheDocument()
  await waitFor(() => expect(b.getByText('1fadb59d')).toBeInTheDocument())
  expect(b.getByText('HomeWiFi · 192.168.1.34')).toBeInTheDocument()
  expect(b.getByText(phrase('เปลี่ยนขาบอร์ดและตั้ง IP เอง ทำได้ที่หน้างานผ่านหน้าเว็บของบอร์ดเท่านั้น'))).toBeInTheDocument()
  expect(b.queryByText(phrase('บอร์ดนี้ใช้คีย์ทดสอบ อัปเดตทางเว็บของบอร์ดไม่ปลอดภัย'))).toBeNull()
})

test('a board with the test key is warned about', async () => {
  const tb = setup()
  tb.deviceFw.d1 = { running: '0.4.0', state: null, error: null, stateTs: null, keyFp: 'deadbeef', devKey: true }
  await open(tb)
  expect(await panel('บอร์ด').findByText(phrase('บอร์ดนี้ใช้คีย์ทดสอบ อัปเดตทางเว็บของบอร์ดไม่ปลอดภัย'))).toBeInTheDocument()
})

test('a history that cannot be read says so, not "no events", and keeps the alarms already known', async () => {
  const tb = setup()
  tb.alarms = { d1: [alarm({ id: 'a1', startTs: NOW - 3_600_000, name: 'น้ำร้อน' })] }
  tb.clearedAlarms = async () => {
    throw new Error('boom')
  }
  await open(tb)
  const h = panel('ประวัติของบ่อนี้')
  expect(await h.findByText('อ่านประวัติไม่ได้')).toBeInTheDocument()
  expect(h.queryByText('ยังไม่มีเหตุการณ์ใน 7 วัน')).toBeNull()
  expect(h.getByText('น้ำร้อน')).toBeInTheDocument()
})

test('history mixes alarms and audit rows, newest first', async () => {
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
  await open(tb)
  const h = panel('ประวัติของบ่อนี้')
  await waitFor(() => expect(h.getAllByRole('row').length).toBe(5))
  const rows = h.getAllByRole('row').slice(1)
  expect(rows[0]).toHaveTextContent('สั่ง เปิดปั๊มน้ำ')
  expect(rows[0]).toHaveTextContent('tech@shop.co')
  expect(rows[0]).toHaveTextContent('ส่งคำสั่งแล้ว')
  expect(rows[1]).toHaveTextContent('ช่างแก้ กันปั๊มเดินแห้ง')
  expect(rows[1]).toHaveTextContent('ไม่สำเร็จ')
  expect(rows[2]).toHaveTextContent('น้ำร้อน')
  expect(rows[2]).toHaveTextContent('ยังไม่แก้')
  expect(rows[3]).toHaveTextContent('ค่า pH')
  expect(rows[3]).toHaveTextContent('กลับมาปกติ')
  expect(h.queryByText('อ่านบันทึกการสั่งงานไม่ได้')).toBeNull()
})

test('when the audit cannot be read the history shows the alarms and says so', async () => {
  const tb = setup()
  tb.alarms = { d1: [alarm({})] }
  tb.auditLog = async () => {
    throw new Error('403')
  }
  await open(tb)
  const h = panel('ประวัติของบ่อนี้')
  expect(await h.findByText('อ่านบันทึกการสั่งงานไม่ได้')).toBeInTheDocument()
  expect(h.getByText('น้ำร้อน')).toBeInTheDocument()
})

test('shop pond screen has no axe violations at 1280 and 360 px', async () => {
  for (const wide of [true, false]) {
    width(wide)
    const r = renderApp(setup({ telemetry: { dry_run_state: 'locked', dry_run_trips: 3 } }), '/shop/pond/d1')
    await screen.findByRole('region', { name: 'กราฟความเย็น' })
    await screen.findByRole('region', { name: 'ประวัติของบ่อนี้' })
    expect(await axe(r.container)).toHaveNoViolations()
    r.unmount()
  }
})

test('cooling points can be removed down to the minimum and the save carries the rest', async () => {
  const user = userEvent.setup()
  const tb = setup()
  await open(tb)
  const c = panel('กราฟความเย็น')
  await user.click(c.getByRole('button', { name: 'ลบจุด 1' }))
  expect(c.queryByRole('button', { name: 'ลดอุณหภูมิจุดที่ 3' })).toBeNull()
  // two points left: the minimum, nothing more to remove
  expect(c.queryByRole('button', { name: /^ลบจุด/ })).toBeNull()
  await user.click(c.getByRole('button', { name: 'บันทึก' }))
  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect((tb.shopCalls[0].params as { points: unknown[] }).points).toEqual([{ temp_c_x10: 270, output_mv: 4950 }, { temp_c_x10: 280, output_mv: 10000 }])
})

test('opening the pond screen never writes to ThingsBoard', async () => {
  const tb = setup()
  await open(tb)
  await panel('ประวัติของบ่อนี้').findByText(/ยังไม่มีเหตุการณ์|สั่ง|ช่างแก้/)
  expect(tb.ensuredAssets).toEqual([])
  expect(tb.shopCalls).toEqual([])
  expect(tb.rpcCalls.every((c) => c.method === 'protection.measure.get')).toBe(true)
})

test('a pond without a shop asset shows the device history and alarms only', async () => {
  const tb = setup()
  tb.shopAssetIds.d1 = null
  tb.alarms = { d1: [alarm({})] }
  tb.audit = { d1: [{ ts: NOW - 600_000, user: 'tech@shop.co', action: 'RPC_CALL', data: { method: 'pump.start' }, ok: true }] }
  await open(tb)
  const h = panel('ประวัติของบ่อนี้')
  expect(await h.findByText('สั่ง เปิดปั๊มน้ำ')).toBeInTheDocument()
  expect(h.getByText('น้ำร้อน')).toBeInTheDocument()
  expect(h.queryByText('อ่านบันทึกการสั่งงานไม่ได้')).toBeNull()
})

test('after a save the board reports a clamped value: the panel follows the board and is not dirty', async () => {
  const tb = setup()
  const user = userEvent.setup()
  await open(tb)
  const p = panel('กันปั๊มเดินแห้ง')
  await user.click(p.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }))
  await user.click(p.getByRole('button', { name: 'บันทึก' }))
  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect(await p.findByText('บอร์ดใช้ค่าใหม่แล้ว')).toBeInTheDocument()
  expect(p.getByText('16 วินาที', { selector: '[data-value="16"]' })).toBeInTheDocument()
  act(() => tb.push('d1', makeSnapshot({ client: { cfg_protection: { ...PROTECTION, pump: { ...PROTECTION.pump, prime_sec: 18 } } } }, Date.now())))
  expect(await p.findByText('18 วินาที', { selector: '[data-value="18"]' })).toBeInTheDocument()
  expect(p.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
})

test('a change the board reports while nobody is editing is shown, also while a draft was left behind', async () => {
  const tb = setup()
  const user = userEvent.setup()
  await open(tb)
  const p = panel('กันปั๊มเดินแห้ง')
  act(() => tb.push('d1', makeSnapshot({ client: { cfg_protection: { ...PROTECTION, pump: { ...PROTECTION.pump, prime_sec: 25 } } } }, Date.now())))
  expect(await p.findByText('25 วินาที', { selector: '[data-value="25"]' })).toBeInTheDocument()
  // a draft, then another technician changes the board: the board's value wins
  await user.click(p.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }))
  expect(p.getByText('26 วินาที', { selector: '[data-value="26"]' })).toBeInTheDocument()
  act(() => tb.push('d1', makeSnapshot({ client: { cfg_protection: { ...PROTECTION, pump: { ...PROTECTION.pump, prime_sec: 40 } } } }, Date.now())))
  expect(await p.findByText('40 วินาที', { selector: '[data-value="40"]' })).toBeInTheDocument()
  expect(p.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
})

test('the cooling panel follows the board after a save and a later change', async () => {
  const tb = setup()
  const user = userEvent.setup()
  await open(tb)
  const c = panel('กราฟความเย็น')
  await user.click(c.getByRole('button', { name: 'เพิ่มแรงจุดที่ 1' }))
  await user.click(c.getByRole('button', { name: 'บันทึก' }))
  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect(await c.findByText('บอร์ดใช้ค่าใหม่แล้ว')).toBeInTheDocument()
  const pts = (mv: number) => COOLING.points.map((p, i) => (i === 0 ? { ...p, output_mv: mv } : p))
  act(() => tb.push('d1', makeSnapshot({ client: { cfg_cooling: { ...COOLING, points: pts(2000) } } }, Date.now())))
  expect(await c.findByText('20%', { selector: '[data-value="20"]' })).toBeInTheDocument()
  expect(c.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
})

test('one failed read of the measurement keeps the last known state, so the button does not come back', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const tb = setup()
  let reads = 0
  tb.onRpc('protection.measure.get', () => (reads++ >= 1 ? { ok: false, error: 'network', reply: null } : { ok: true, reply: { state: 'idle' } }))
  tb.onShop('protection.measure.set', { ok: true, reply: { state: 'running', elapsed_ms: 1000 } })
  await open(tb)
  const p = panel('กันปั๊มเดินแห้ง')
  await user.click(p.getByRole('button', { name: 'วัดเวลาน้ำขึ้นใหม่' }))
  expect(await p.findByRole('button', { name: 'หยุดวัด' })).toBeInTheDocument()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2100)
  })
  expect(p.getByRole('button', { name: 'หยุดวัด' })).toBeInTheDocument()
  expect(p.queryByRole('button', { name: 'วัดเวลาน้ำขึ้นใหม่' })).toBeNull()
})
