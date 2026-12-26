import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { RpcResult, TbAlarm } from '@/tb/client'
import { createFakeNotify, defaultNotifyMe } from '@/test/fakeNotify'
import { createFakeTb, makeSnapshot, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { setReducedMotion } from '@/test/setup'
import { lockedSnapshot, noDataSnapshot, offlineSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = Date.now()

function history() {
  // one point every 2 minutes for the last 24 hours (the board sends every 30 s)
  const points = Array.from({ length: 720 }, (_, i) => ({ ts: NOW - (719 - i) * 2 * 60_000, value: 26 + Math.sin(i / 60) / 2 }))
  return { p1: { pt100_temp_c: points } }
}

const POND = { id: 'p1', name: 'fishpump-000001', label: 'บ่อ ก' }

function pond(snap = okSnapshot(NOW), extra: Partial<Parameters<typeof createFakeTb>[0]> = {}) {
  return createFakeTb({ ponds: [POND], snapshots: { p1: snap }, histories: history(), ...extra })
}

function alarm(over: Partial<TbAlarm>): TbAlarm {
  return {
    id: 'a1', type: 'rule_9', severity: 'CRITICAL', acknowledged: false, startTs: NOW - 10 * 60_000, name: 'น้ำร้อนเกิน',
    ruleId: 9, deviceId: 'p1', signal: 'pt100_temp_c', value: 31.2, status: 'ACTIVE', clearTs: null, shopAck: null, ...over,
  }
}

function deferred() {
  let resolve: (r: RpcResult) => void = () => {}
  const promise = new Promise<RpcResult>((r) => (resolve = r))
  return { promise, resolve }
}

const methods = (tb: FakeTb) => tb.rpcCalls.map((c) => c.method)
const card = (name: string | RegExp) => screen.getByRole('button', { name }).closest('.card') as HTMLElement
const PUMP_BTN_NAME = /^ปั๊ม.*(ทำงานอยู่|หยุดอยู่|สั่งไม่ได้|ถูกล็อก)|กำลังส่งคำสั่งปั๊มน้ำ/
const pumpBtn = () => screen.getByRole('button', { name: PUMP_BTN_NAME })
const findPumpBtn = () => screen.findByRole('button', { name: PUMP_BTN_NAME })

test('healthy: green hero ปลาปลอดภัย · ทุกค่าปกติ and อัปเดตเมื่อ', async () => {
  const { container } = renderApp(pond(), '/pond/p1')
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
  expect(screen.getByText(phrase(/^อัปเดตเมื่อ \d+ วินาทีที่แล้ว$/))).toBeInTheDocument()
  expect(container.querySelector('.status.ok')).not.toBeNull()
  // no duplicate status line under the pond title; the hero banner carries it
  expect(within(screen.getByRole('banner')).queryByText('ปกติ')).toBeNull()
  expect(screen.getByRole('img', { name: /^อุณหภูมิน้ำ 26.4 °C ปกติ อยู่ในช่วงปกติ/ })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /^ค่า pH 7.6 pH ปกติ อยู่ในช่วงปกติ/ })).toBeInTheDocument()
  expect([...container.querySelectorAll('[data-open]')].map((b) => b.textContent)).toEqual(['อุณหภูมิน้ำ', 'ค่า pH', 'ปั๊มน้ำ', 'ชิลเลอร์', 'ล้างกรอง', 'ไฟฟ้าตอนนี้'])
  expect(container.querySelector('.card.alarm')).toBeNull()
  expect(await screen.findByRole('img', { name: /กราฟอุณหภูมิน้ำ 24 ชั่วโมง/ })).toBeInTheDocument()
  await waitFor(() => expect(container.querySelector('[data-line]')).not.toBeNull())
  expect(container.querySelector('[data-gap]')).toBeNull()
  expect(screen.getByRole('link', { name: 'ดูกราฟ' })).toHaveAttribute('href', '/graph')
  // the guard sits in the pump card, under the switch
  expect(within(card('ปั๊มน้ำ')).getByText('กันเดินแห้ง')).toBeInTheDocument()
  expect(within(card('ปั๊มน้ำ')).getByText('เฝ้าอยู่')).toBeInTheDocument()
})

test('danger: red hero with the alert title; ดู opens the alert; the wrong value\'s card is alarm', async () => {
  const tb = pond(okSnapshot(NOW, { pt100_temp_c: 31.2 }), { alarms: { p1: [alarm({})] } })
  const { container, router } = renderApp(tb, '/pond/p1')
  expect(await screen.findByText(phrase('ต้องแก้ตอนนี้: น้ำร้อนเกิน'))).toBeInTheDocument()
  expect(container.querySelector('.status.bad')).not.toBeNull()
  const alarms = [...container.querySelectorAll('.card.alarm')]
  expect(alarms).toEqual([card('อุณหภูมิน้ำ')])
  // the alerts tab carries the count of what is not acknowledged
  await waitFor(() => expect(container.querySelector('.bcnt')).toHaveTextContent('1'))
  await userEvent.click(screen.getByRole('button', { name: 'ดู' }))
  expect(router.state.location.pathname).toBe('/alerts/a1')
})

test('offline: hero off บอร์ดไม่ตอบ, every card says its last time, the switch is disabled with its reason', async () => {
  const tb = pond(offlineSnapshot(NOW))
  const { container } = renderApp(tb, '/pond/p1')
  expect(await screen.findByText(phrase('บอร์ดไม่ตอบ'))).toBeInTheDocument()
  expect(container.querySelector('.status.off')).not.toBeNull()
  expect(screen.getByText(phrase(/^ค่าล่าสุด \d\d:\d\d น\. · บอร์ดยังคุมปั๊มเองตามรอบ$/))).toBeInTheDocument()
  // temperature, pH, pump, chiller and wash say "ล่าสุด 15:12 น."; the power card says its own
  expect(screen.getAllByText(/^ล่าสุด \d\d:\d\d น\.$/)).toHaveLength(5)
  expect(within(card(/^ไฟฟ้า/)).getByText(phrase(/^ค่าเมื่อ \d\d:\d\d น\.$/))).toBeInTheDocument()
  expect(pumpBtn()).toBeDisabled()
  expect(screen.getByText(phrase('บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'))).toBeInTheDocument()
  await userEvent.click(pumpBtn())
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(tb.rpcCalls).toHaveLength(0)
})

test('a board that just went offline: its fresh-looking gauges read as old values, never "ปกติ"', async () => {
  const snap = okSnapshot(NOW)
  snap.server.active = { ts: NOW, value: false }
  renderApp(pond(snap), '/pond/p1')
  expect(await screen.findByText(phrase('บอร์ดไม่ตอบ'))).toBeInTheDocument()
  for (const name of [/^อุณหภูมิน้ำ/, /^ค่า pH/]) {
    const c = card(name)
    expect(within(c).getByText('ค่าเก่า')).toBeInTheDocument()
    expect(within(c).queryByText('ปกติ')).toBeNull()
  }
})

test('the chiller card draws its strength as a ring; an offline board has no ring, only —', async () => {
  const snap = okSnapshot(NOW)
  snap.telemetry.cooling_duty_pct = { ts: NOW - 1000, value: 60 }
  const { unmount } = renderApp(pond(snap), '/pond/p1')
  const c = (await screen.findByRole('button', { name: /^ชิลเลอร์/ })).closest('.card') as HTMLElement
  const ring = within(c).getByRole('img', { name: /^แรงทำความเย็น \d+%$/ })
  expect(ring.querySelector('circle.pcr-f')).not.toBeNull()
  unmount()
  renderApp(pond(offlineSnapshot(NOW)), '/pond/p1')
  const c2 = (await screen.findByRole('button', { name: /^ชิลเลอร์/ })).closest('.card') as HTMLElement
  expect(within(c2).queryByRole('img', { name: /แรงทำความเย็น/ })).toBeNull()
  expect(within(c2).getByText('—')).toBeInTheDocument()
})

test('the wash card reads the countdown big with a bar; stopped it says หยุด with no clock', async () => {
  const t = Date.now()
  const snap = okSnapshot(t)
  snap.client.cfg_pump = { ts: t - 1000, value: { wash_on: 120, wash_off: 14400 } }
  snap.telemetry.wash_running = { ts: t - 1000, value: true }
  snap.telemetry.wash_phase = { ts: t - 1000, value: 'OFF' }
  snap.telemetry.wash_countdown_sec = { ts: t - 1000, value: 9600 }
  const { unmount } = renderApp(pond(snap), '/pond/p1')
  const c = (await screen.findByRole('button', { name: /^ล้างกรอง/ })).closest('.card') as HTMLElement
  expect(within(c).getByRole('img', { name: /^ล้างรอบถัดไปในอีก/ })).toHaveTextContent('2:39')
  // 9600 s left out of 14400 s (4 h rest) = 1/3 elapsed (33%)
  expect(c.querySelector<HTMLElement>('.pwbar i')?.style.width).toBe('33%')
  unmount()
  const t2 = Date.now()
  const washing = okSnapshot(t2)
  washing.client.cfg_pump = { ts: t2 - 1000, value: { wash_on: 120, wash_off: 14400 } }
  washing.telemetry.wash_running = { ts: t2 - 1000, value: true }
  washing.telemetry.wash_phase = { ts: t2 - 1000, value: 'ON' }
  washing.telemetry.wash_countdown_sec = { ts: t2 - 1000, value: 30 }
  const wView = renderApp(pond(washing), '/pond/p1')
  const cw = (await screen.findByRole('button', { name: /^ล้างกรอง/ })).closest('.card') as HTMLElement
  // 30 s left out of 120 s (2 min wash) = 75% elapsed (never 25% remaining)
  const pct = parseInt(cw.querySelector<HTMLElement>('.pwbar i')?.style.width ?? '', 10)
  expect(pct).toBeGreaterThanOrEqual(75)
  expect(pct).toBeLessThan(85)
  wView.unmount()
  renderApp(pond(okSnapshot(NOW)), '/pond/p1')
  const c2 = (await screen.findByRole('button', { name: /^ล้างกรอง/ })).closest('.card') as HTMLElement
  expect(within(c2).getByText('หยุด')).toBeInTheDocument()
  expect(c2.querySelector('.pwbig')).toBeNull()
})

test('pump locked: the pump card says ปั๊มถูกล็อก in bad and opens the pump page', async () => {
  const { container, router } = renderApp(pond(lockedSnapshot(NOW)), '/pond/p1')
  expect(await screen.findByText(phrase('ต้องแก้ตอนนี้: ปั๊มน้ำถูกล็อก'))).toBeInTheDocument()
  const pump = card('ปั๊มน้ำ')
  expect(pump.querySelector('.pword')).toHaveTextContent('ปั๊มถูกล็อก')
  expect(pump.querySelector('.pword')).toHaveClass('bad')
  expect(pump).toHaveClass('alarm')
  expect(pumpBtn()).toHaveClass('pbtn', 'locked')
  expect(pumpBtn()).toBeEnabled()
  expect(container.querySelectorAll('.card.alarm')).toHaveLength(2) // the pump, and the temperature that is out of range in this sample
  await userEvent.click(pumpBtn())
  expect(router.state.location.pathname).toBe('/pond/p1/pump')
})

test('sensor broken, as the board really sends it: the old temperature stays on ThingsBoard but is not shown', async () => {
  const snap = okSnapshot(NOW, { pt100_fault: true, water_sensor_fault: true })
  for (const k of ['pt100_temp_c', 'water_temp_c']) snap.telemetry[k].ts = NOW - 60_000
  snap.telemetry.water_sensor_fault.ts = NOW - 1000
  snap.telemetry.pt100_fault.ts = NOW - 1000
  renderApp(pond(snap), '/pond/p1')
  await findPumpBtn()
  const temp = card('อุณหภูมิน้ำ')
  expect(within(temp).getByText('—')).toBeInTheDocument()
  expect(within(temp).getByText('เซนเซอร์ไม่ส่งค่า')).toBeInTheDocument()
  expect(within(temp).queryByText('26.4')).toBeNull()
})

test('sensor broken: that gauge shows — and เซนเซอร์ไม่ส่งค่า', async () => {
  const tb = pond(okSnapshot(NOW, { pt100_temp_c: null, water_temp_c: null, pt100_fault: true }))
  renderApp(tb, '/pond/p1')
  await findPumpBtn()
  const temp = card('อุณหภูมิน้ำ')
  expect(within(temp).getByText('—')).toBeInTheDocument()
  expect(within(temp).getByText('เซนเซอร์ไม่ส่งค่า')).toBeInTheDocument()
  expect(within(card('ค่า pH')).queryByText('เซนเซอร์ไม่ส่งค่า')).toBeNull()
})

test('loading: skeleton, AppBar and BottomNav already there', async () => {
  const tb = pond()
  tb.snapshot = () => new Promise(() => {})
  tb.snapshots = {}
  const { container } = renderApp(tb, '/pond/p1')
  await waitFor(() => expect(screen.getByRole('banner')).toHaveTextContent('บ่อ ก'))
  expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
  expect(screen.getByRole('navigation', { name: 'เมนู' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: PUMP_BTN_NAME })).toBeNull()
})

test('another pond in danger: strip with ดู that switches pond', async () => {
  const tb = createFakeTb({
    ponds: [POND, { id: 'p2', name: 'fishpump-000002', label: 'บ่อ ข' }],
    snapshots: { p1: okSnapshot(NOW), p2: lockedSnapshot(NOW) },
  })
  const { router } = renderApp(tb, '/pond/p1')
  const strip = await screen.findByRole('alert')
  expect(within(strip).getByText(phrase('บ่อ ข มีเรื่องอันตราย'))).toBeInTheDocument()
  await userEvent.click(within(strip).getByRole('button', { name: 'ดู' }))
  expect(router.state.location.pathname).toBe('/pond/p2')
  expect(await findPumpBtn()).toBeInTheDocument()
})

describe('phone offline', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'onLine')
  })

  test('strip มือถือไม่มีอินเทอร์เน็ต and every command disabled; back online takes it away', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    const tb = pond()
    renderApp(tb, '/pond/p1')
    await findPumpBtn()
    expect(document.querySelector('.strip.off')).toHaveTextContent('มือถือไม่มีอินเทอร์เน็ต')
    expect(pumpBtn()).toBeDisabled()
    expect(screen.getByText(phrase('มือถือไม่มีอินเทอร์เน็ต สั่งปั๊มไม่ได้ตอนนี้'))).toBeInTheDocument()
    await userEvent.click(pumpBtn())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(tb.rpcCalls).toHaveLength(0)
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(document.querySelector('.strip.off')).toBeNull())
    expect(pumpBtn()).toBeEnabled()
  })
})

test('switch on a running pump opens หยุดปั๊มนานเท่าไร; 30 นาที sends exactly one pump.control with resume_after_min 30; the switch flips only after the board reports', async () => {
  const tb = pond()
  const d = deferred()
  tb.onRpc('pump.control', () => d.promise)
  renderApp(tb, '/pond/p1')
  await findPumpBtn()
  expect(pumpBtn()).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(pumpBtn())
  const sheet = await screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
  expect(within(sheet).getByText(phrase('ครบเวลาแล้ว ปั๊มกลับมาทำงานตามรอบเอง'))).toBeInTheDocument()
  expect(within(sheet).getAllByRole('radio').map((r) => r.textContent?.replace(/ปั๊มกลับมา.*|ระวัง.*/, ''))).toEqual(['15 นาที', '30 นาที', '1 ชั่วโมง', 'จนกว่าจะสั่งเปิด'])
  await userEvent.click(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
  expect(tb.rpcCalls).toEqual([{ deviceId: 'p1', method: 'pump.control', params: { system: 'water', action: 'stop', resume_after_min: 30 } }])
  // waiting: the button is busy and has not changed state
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(pumpBtn()).toHaveAttribute('aria-busy', 'true')
  expect(pumpBtn()).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByText(phrase('กำลังส่งไปที่บอร์ด…'))).toBeInTheDocument()
  expect(screen.queryByText(/หยุดปั๊มน้ำแล้ว/)).toBeNull()
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  expect(await screen.findByText(phrase(/^หยุดปั๊มน้ำแล้ว จะเปิดเองเวลา \d\d:\d\d น\.$/))).toBeInTheDocument()
  expect(pumpBtn()).not.toHaveAttribute('aria-busy')
  expect(screen.queryByText(phrase('กำลังส่งไปที่บอร์ด…'))).toBeNull()
  // the command went through but the board has not said so yet
  expect(pumpBtn()).toHaveAttribute('aria-pressed', 'true')
  act(() => tb.push('p1', makeSnapshot({ telemetry: { relay1_on: false, pump_phase: 'IDLE', pump_resume_sec: 1800, flow_on: false } }, NOW + 1000)))
  await waitFor(() => expect(pumpBtn()).toHaveAttribute('aria-pressed', 'false'))
  expect(methods(tb)).toEqual(['pump.control'])
})

test('the stop sheet has a ยกเลิก that closes it and sends nothing', async () => {
  const tb = pond()
  renderApp(tb, '/pond/p1')
  await findPumpBtn()
  await userEvent.click(pumpBtn())
  const sheet = await screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
  await userEvent.click(within(sheet).getByRole('button', { name: 'ยกเลิก' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(tb.rpcCalls).toHaveLength(0)
})

test('switch on a stopped pump starts the job and opens working/start', async () => {
  const tb = pond(okSnapshot(NOW, { relay1_on: false, pump_phase: 'IDLE', flow_on: false }))
  const { router } = renderApp(tb, '/pond/p1')
  await findPumpBtn()
  expect(pumpBtn()).toHaveAttribute('aria-pressed', 'false')
  await userEvent.click(pumpBtn())
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1/working/start'))
  expect(methods(tb)).toEqual(['pump.start'])
})

test('double tap on the switch sends one command', async () => {
  const tb = pond(okSnapshot(NOW, { relay1_on: false, pump_phase: 'IDLE', flow_on: false }))
  const d = deferred()
  tb.onRpc('pump.start', () => d.promise)
  renderApp(tb, '/pond/p1')
  await findPumpBtn()
  await userEvent.dblClick(pumpBtn())
  expect(methods(tb)).toEqual(['pump.start'])
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
})

test('double tap on a running pump\'s switch and a double tap on a time still send one stop', async () => {
  const tb = pond()
  const d = deferred()
  tb.onRpc('pump.control', () => d.promise)
  renderApp(tb, '/pond/p1')
  await findPumpBtn()
  await userEvent.dblClick(pumpBtn())
  const sheet = await screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
  await userEvent.dblClick(within(sheet).getByRole('radio', { name: /^15 นาที/ }))
  expect(methods(tb)).toEqual(['pump.control'])
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
})

test('every card opens its page', async () => {
  const cases: Array<[string | RegExp, string]> = [
    ['อุณหภูมิน้ำ', '/pond/p1/water/temp'],
    ['ค่า pH', '/pond/p1/water/ph'],
    ['ปั๊มน้ำ', '/pond/p1/pump'],
    ['ชิลเลอร์', '/pond/p1/cooling'],
    ['ล้างกรอง', '/pond/p1/wash'],
    [/^ไฟฟ้า/, '/pond/p1/power'],
  ]
  for (const [name, path] of cases) {
    const { router, unmount } = renderApp(pond(), '/pond/p1')
    await userEvent.click(await screen.findByRole('button', { name }))
    expect(router.state.location.pathname).toBe(path)
    unmount()
  }
})

test('a pond with no data says so and offers no switch to press', async () => {
  const { container } = renderApp(pond(noDataSnapshot(NOW)), '/pond/p1')
  expect(await screen.findByText(phrase('ยังไม่มีข้อมูลจากบอร์ด'))).toBeInTheDocument()
  expect(screen.queryByText('ปลาปลอดภัย')).toBeNull()
  const text = container.textContent ?? ''
  expect(text).not.toContain('NaN')
  expect(text).not.toMatch(/(^|[^0-9.])0(\.0)?°/)
  expect(pumpBtn()).toBeDisabled()
  expect(screen.getAllByText('ยังไม่มีข้อมูล').length).toBeGreaterThanOrEqual(2)
})

test('old values while the board is still active keep the switch enabled and say they are old', async () => {
  renderApp(pond(makeSnapshot({ ...okParts() }, NOW - 120_000)), '/pond/p1')
  expect((await screen.findAllByText('ค่าเก่า')).length).toBeGreaterThanOrEqual(2)
  expect(screen.getByText(phrase(/^ค่าเมื่อ \d\d:\d\d น\.$/))).toBeInTheDocument()
  expect(document.querySelector('.status.warn')).not.toBeNull()
  expect(pumpBtn()).toBeEnabled()
})

function okParts() {
  const s = okSnapshot(NOW)
  const plain = (b: Record<string, { value: unknown }>) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value]))
  return { telemetry: plain(s.telemetry), client: plain(s.client), server: plain(s.server) }
}

test('a power meter that does not answer says so where the watts would be', async () => {
  const s = okSnapshot(NOW, { pump_power_w: null, pump_meter_fault: true, chiller_meter_fault: false })
  renderApp(pond(s), '/pond/p1')
  expect(await screen.findByText('มิเตอร์ไม่ตอบ')).toBeInTheDocument()
  expect(screen.getAllByText('มิเตอร์ไม่ตอบ')).toHaveLength(1)
})

test('the pump card of an owner-stopped pump in a dry-run wait promises no retry, is not pressable, and opens the pump page', async () => {
  const snap = okSnapshot(NOW, { relay1_on: false, pump_phase: 'IDLE', pump_is_running: false, pump_resume_sec: 0, dry_run_state: 'wait', dry_run_wait_sec: 600, dry_run_trips: 1 })
  const tb = pond(snap)
  const { router } = renderApp(tb, '/pond/p1')
  await findPumpBtn()
  const pump = card('ปั๊มน้ำ')
  expect(pump).toHaveTextContent('หยุดอยู่')
  expect(pump).toHaveTextContent(/เปิดได้หลัง \d{2}:\d{2} น\./)
  expect(pump).not.toHaveTextContent('จะลองเปิดเอง')
  expect(pumpBtn()).toBeDisabled()
  await userEvent.click(within(pump).getByRole('button', { name: 'ปั๊มน้ำ' }))
  expect(router.state.location.pathname).toBe('/pond/p1/pump')
  expect(tb.rpcCalls).toHaveLength(0)
})

test.each(['light', 'dark'] as const)('pond page has no axe violations (%s)', async (theme) => {
  const { container } = renderApp(pond(), '/pond/p1', { theme })
  await findPumpBtn()
  expect(container.querySelector(`.f[data-theme="${theme}"]`)).not.toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('pond page has no axe violations with the stop sheet open and when in danger', async () => {
  const tb = pond(okSnapshot(NOW, { pt100_temp_c: 31.2 }), { alarms: { p1: [alarm({})] } })
  const { container } = renderApp(tb, '/pond/p1')
  await screen.findByText(phrase('ต้องแก้ตอนนี้: น้ำร้อนเกิน'))
  expect(await axe(container)).toHaveNoViolations()
  await userEvent.click(pumpBtn())
  await screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
  expect(await axe(document.body)).toHaveNoViolations()
})

test('numbers tick from the old value, not from 0, and a pushed value does not remount the total', async () => {
  setReducedMotion(false)
  const tb = pond()
  const { container } = renderApp(tb, '/pond/p1')
  await findPumpBtn()
  const big = () => container.querySelector('.pbig')!
  await waitFor(() => expect(big().textContent).toBe('800'))
  const el = big()
  act(() => tb.push('p1', makeSnapshot({ telemetry: { pump_power_w: 400 } }, NOW)))
  const seen = big().textContent
  expect(Number(seen)).toBeGreaterThanOrEqual(800)
  expect(seen).not.toBe('0')
  expect(big()).toBe(el)
})

describe('a locked pump', () => {
  const lockAlarm = alarm({ id: 'dr', type: 'rule_65001', severity: 'CRITICAL', name: 'ปั๊มน้ำเดินแห้ง', ruleId: 65001, signal: null, value: null, startTs: new Date(2026, 10, 30, 19, 28).getTime() })

  // bench 2026-12-02: dry_run_state is resent every 30 s, so its timestamp is the last report, not the lock
  test('is dated by its dry-run alarm, never by the last report of dry_run_state; ดู opens the pump page', async () => {
    const { router } = renderApp(pond(lockedSnapshot(NOW), { alarms: { p1: [lockAlarm] } }), '/pond/p1')
    expect(await screen.findByText(phrase('กันเดินแห้งตัดปั๊ม 3 ครั้งติด ตั้งแต่ 19:28 น.'))).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'ดู' }))
    expect(router.state.location.pathname).toBe('/pond/p1/pump')
  })

  test('without a dry-run alarm the hero gives no time', async () => {
    renderApp(pond(lockedSnapshot(NOW)), '/pond/p1')
    expect(await screen.findByText(phrase('กันเดินแห้งตัดปั๊ม 3 ครั้งติด'))).toBeInTheDocument()
  })

  test('and an unrelated critical alarm: ดู still opens the pump page, not that alarm', async () => {
    const other = alarm({ id: 'other', type: 'rule_6', ruleId: 6, name: 'ปั๊มน้ำไม่ทำงานตามคำสั่ง', signal: null, value: null })
    const { router } = renderApp(pond(lockedSnapshot(NOW), { alarms: { p1: [other, lockAlarm] } }), '/pond/p1')
    await userEvent.click(await screen.findByRole('button', { name: 'ดู' }))
    expect(router.state.location.pathname).toBe('/pond/p1/pump')
  })

  test('has no axe violations', async () => {
    const { container } = renderApp(pond(lockedSnapshot(NOW), { alarms: { p1: [lockAlarm] } }), '/pond/p1')
    await findPumpBtn()
    expect(await axe(container)).toHaveNoViolations()
  })
})

test('another pond in danger and this pond in danger: only one primary button, so the dev guard stays quiet', async () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const tb = createFakeTb({
      ponds: [POND, { id: 'p2', name: 'fishpump-000002', label: 'บ่อ ข' }],
      snapshots: { p1: okSnapshot(NOW, { pt100_temp_c: 31.2 }), p2: lockedSnapshot(NOW) },
      alarms: { p1: [alarm({})] },
    })
    const { container } = renderApp(tb, '/pond/p1')
    await screen.findByText(phrase('บ่อ ข มีเรื่องอันตราย'))
    await screen.findByText(phrase('ต้องแก้ตอนนี้: น้ำร้อนเกิน'))
    expect(screen.getAllByRole('button', { name: 'ดู' })).toHaveLength(2)
    expect(container.querySelectorAll('.btnp')).toHaveLength(1)
    await act(async () => {})
    expect(err.mock.calls.filter((c) => String(c[0]).includes('only one primary'))).toEqual([])
  } finally {
    err.mockRestore()
  }
})

test('pond shows Telegram invite when none, broken strip when broken, and stays quiet when unavailable', async () => {
  const none = createFakeNotify()
  const a = renderApp(pond(), '/pond/p1', { notify: none })
  expect(await screen.findByText('ยังไม่ได้รับแจ้งเตือนทาง Telegram')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'เชื่อม Telegram' })).toBeInTheDocument()
  a.unmount()

  const broken = createFakeNotify({
    state: defaultNotifyMe({ telegram: { state: 'broken', username: 'u' }, email: 'a@b' }),
  })
  const b = renderApp(pond(), '/pond/p1', { notify: broken })
  expect(await screen.findByText(phrase('Telegram หลุด · ข้อความเตือนอาจส่งไม่ถึง'))).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'เชื่อมใหม่' })).toBeInTheDocument()
  b.unmount()

  const down = createFakeNotify({ unavailable: true })
  renderApp(pond(), '/pond/p1', { notify: down })
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
  expect(screen.queryByText(/Telegram/)).toBeNull()
})
