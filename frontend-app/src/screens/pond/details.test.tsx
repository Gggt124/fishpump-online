import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { startOfToday } from '@/domain/today'
import type { RpcResult } from '@/tb/client'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { okSnapshot, offlineSnapshot } from '@/test/snapshots'

const NOW = Date.now()
const MIDNIGHT = startOfToday(NOW)

function withConfig(extraTel: Record<string, unknown> = {}) {
  const s = okSnapshot(NOW, { pump_active_set: 1, float_high: false, pump_cycle_sec: 1800, ...extraTel })
  s.client.cfg_pump = { ts: NOW, value: { water_set1_on: 1800, water_set1_off: 1800, water_set2_on: 600, water_set2_off: 3000 } }
  s.client.cfg_cooling = {
    ts: NOW,
    value: { points: [{ temp_c: 26, output_mv: 0 }, { temp_c: 28, output_mv: 10000 }], min_off_sec: 180, mode: 'auto' },
  }
  s.telemetry.cooling_duty_pct = { ts: NOW, value: 45 }
  s.telemetry.cooling_sensor_state = { ts: NOW, value: 'ok' }
  return s
}

test('pump screen shows the active set and the float position', async () => {
  renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1/pump')
  expect(await screen.findByRole('heading', { name: 'ปั๊มน้ำ' })).toBeInTheDocument()
  expect(await screen.findByText('รอบตอนนี้: เปิด 30 นาที แล้วพัก 30 นาที วนไปเรื่อยๆ ใช้ชุดเวลา 1 เพราะลูกลอยอยู่ล่าง')).toBeInTheDocument()
})

test('pump screen with the float raised uses set 2', async () => {
  renderApp(createFakeTb({ snapshots: { d1: withConfig({ pump_active_set: 2, float_high: true }) } }), '/pond/d1/pump')
  expect(await screen.findByText('รอบตอนนี้: เปิด 10 นาที แล้วพัก 50 นาที วนไปเรื่อยๆ ใช้ชุดเวลา 2 เพราะลูกลอยยกขึ้น')).toBeInTheDocument()
})

test('pump screen adds up today from history', async () => {
  const tb = createFakeTb({
    snapshots: { d1: withConfig() },
    histories: {
      d1: {
        relay1_on: [
          { ts: MIDNIGHT - 3_600_000, value: false },
          { ts: MIDNIGHT + 60_000, value: true }, { ts: MIDNIGHT + 31 * 60_000, value: false },
        ],
        pump_energy_wh: [{ ts: MIDNIGHT + 60_000, value: 1000 }, { ts: MIDNIGHT + 2 * 60_000, value: 2300 }],
      },
    },
  })
  tb.alarmCounts['d1/rule_65001'] = 2
  renderApp(tb, '/pond/d1/pump')
  const today = await screen.findByRole('region', { name: 'วันนี้' })
  await waitFor(() => expect(within(today).getByText('1.3 kWh')).toBeInTheDocument())
  expect(within(today).getByText('30 นาที')).toBeInTheDocument()
  expect(within(today).getByText('2 ครั้ง')).toBeInTheDocument()
  expect(within(today).getByText('180 W')).toBeInTheDocument()
  const events = screen.getByRole('region', { name: 'เหตุการณ์ล่าสุด' })
  expect(within(events).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    expect.stringContaining('หยุด'),
    expect.stringContaining('เปิด'),
  ])
})

test('the stop button on the pump screen opens the stop sheet', async () => {
  renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'หยุดปั๊มน้ำ' }))
  expect(await screen.findByRole('dialog', { name: 'หยุดปั๊มน้ำไหม?' })).toBeInTheDocument()
})

test('wash now sends pump.control wash start', async () => {
  const tb = createFakeTb({ snapshots: { d1: withConfig() } })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'ล้างกรองตอนนี้ 1 รอบ' }))
  expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'pump.control', params: { system: 'wash', action: 'start' } }])
  expect(await screen.findByText('สั่งล้างกรองแล้ว บอร์ดเริ่มล้าง 1 รอบ')).toBeInTheDocument()
})

test('pump screen buttons are off while the board is offline', async () => {
  renderApp(createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } }), '/pond/d1/pump')
  expect(await screen.findByRole('button', { name: 'ล้างกรองตอนนี้ 1 รอบ' })).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'หยุดปั๊มน้ำ' })).toBeNull()
  expect(screen.getByText('ติดต่อบ่อไม่ได้ สั่งงานไม่ได้ตอนนี้')).toBeInTheDocument()
})

function deferred() {
  let resolve: (r: RpcResult) => void = () => {}
  const promise = new Promise<RpcResult>((r) => (resolve = r))
  return { promise, resolve }
}

test('cooling mode changes only after the board answers ok', async () => {
  const tb = createFakeTb({ snapshots: { d1: withConfig() } })
  const d = deferred()
  tb.onRpc('cooling.mode.set', () => d.promise)
  renderApp(tb, '/pond/d1/cooling')
  const auto = await screen.findByRole('radio', { name: 'อัตโนมัติ', checked: true })
  const off = screen.getByRole('radio', { name: 'ปิดไว้' })
  expect(auto).toBeChecked()
  await userEvent.click(off)
  expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'cooling.mode.set', params: { mode: 'force_off' } }])
  expect(auto).toBeChecked()
  expect(off).not.toBeChecked()
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  await waitFor(() => expect(off).toBeChecked())
})

test('a refused cooling mode says why and keeps the old choice', async () => {
  const tb = createFakeTb({ snapshots: { d1: withConfig() } })
  tb.onRpc('cooling.mode.set', { ok: false, error: 'mode_change_failed', reply: null })
  renderApp(tb, '/pond/d1/cooling')
  await userEvent.click(await screen.findByRole('radio', { name: 'ปิดไว้' }))
  expect(await screen.findByText('บอร์ดทำคำสั่งนี้ไม่สำเร็จ ลองใหม่ ถ้ายังไม่ได้ให้โทรหาช่าง')).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: 'อัตโนมัติ' })).toBeChecked()
})

test('cooling test mode cannot be chosen by the app', async () => {
  const s = withConfig({ cooling_mode_name: 'test' })
  const tb = createFakeTb({ snapshots: { d1: s } })
  renderApp(tb, '/pond/d1/cooling')
  expect(await screen.findByText('ช่างกำลังทดสอบความเย็นอยู่ เปลี่ยนโหมดไม่ได้ตอนนี้')).toBeInTheDocument()
  expect(screen.queryByRole('radio', { name: /ทดสอบ/ })).toBeNull()
  for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
})

test('cooling screen reads the curve, the sensor and the rest time', async () => {
  renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1/cooling')
  expect(await screen.findByText('เริ่มเย็นที่ 26.0° และเย็นแรงสุดที่ 28.0° ถ้าอยากเปลี่ยน ติดต่อช่างประจำบ่อ')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /กราฟแรงทำความเย็น/ })).toBeInTheDocument()
  expect(screen.getByText('กำลังทำความเย็น')).toBeInTheDocument()
  expect(screen.getByText(phrase('แรง 45% · น้ำ 26.4°'))).toBeInTheDocument()
  expect(screen.getByText('อย่างน้อย 3 นาที')).toBeInTheDocument()
  expect(screen.getByText('ปกติ')).toBeInTheDocument()
})

describe('cooling title with a dead sensor', () => {
  const dead = (extra: Record<string, unknown>) => {
    const s = withConfig({ cooling_on: false, cooling_mode_name: 'auto', ...extra })
    s.telemetry.cooling_sensor_state = { ts: NOW, value: 'fault' }
    delete s.telemetry.cooling_duty_pct
    return s
  }
  test('auto mode with a sensor in fault says the chiller is stopped and why, with no strength', async () => {
    const { container } = renderApp(createFakeTb({ snapshots: { d1: dead({ cooling_fault_code: 'read_failed' }) } }), '/pond/d1/cooling')
    expect(await screen.findByRole('heading', { name: 'หยุดอยู่ เซนเซอร์อุณหภูมิเสีย' })).toBeInTheDocument()
    expect(screen.queryByText(/น้ำเย็นพอแล้ว/)).toBeNull()
    expect(container.querySelector('.when')!.textContent).not.toContain('แรง')
  })
  test('a fault code alone is enough, and the strength is dropped even when the board still sends one', async () => {
    const s = withConfig({ cooling_on: false, cooling_mode_name: 'auto', cooling_fault_code: 'out_of_range' })
    const { container } = renderApp(createFakeTb({ snapshots: { d1: s } }), '/pond/d1/cooling')
    expect(await screen.findByRole('heading', { name: 'หยุดอยู่ เซนเซอร์อุณหภูมิเสีย' })).toBeInTheDocument()
    expect(container.querySelector('.when')!.textContent).not.toContain('แรง')
  })
  test('force-off keeps its own title', async () => {
    renderApp(createFakeTb({ snapshots: { d1: dead({ cooling_mode_name: 'force_off', cooling_fault_code: 'read_failed' }) } }), '/pond/d1/cooling')
    expect(await screen.findByRole('heading', { name: 'ปิดความเย็นไว้' })).toBeInTheDocument()
  })
  test('test mode keeps its own title', async () => {
    renderApp(createFakeTb({ snapshots: { d1: dead({ cooling_mode_name: 'test', cooling_fault_code: 'read_failed' }) } }), '/pond/d1/cooling')
    expect(await screen.findByRole('heading', { name: 'ช่างกำลังทดสอบ' })).toBeInTheDocument()
  })
})

test('detail screens have no axe violations', async () => {
  const { container, unmount } = renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1/pump')
  await screen.findByRole('button', { name: 'ล้างกรองตอนนี้ 1 รอบ' })
  expect(await axe(container)).toHaveNoViolations()
  unmount()
  const r = renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1/cooling')
  await screen.findByRole('radio', { name: 'อัตโนมัติ' })
  expect(await axe(r.container)).toHaveNoViolations()
})

test('tapping the cooling tile on the pond page opens the cooling screen', async () => {
  renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1')
  await userEvent.click(await screen.findByRole('button', { name: /^ความเย็น/ }))
  expect(await screen.findByRole('heading', { name: 'ความเย็น' })).toBeInTheDocument()
})

test('a pushed value updates the detail screen', async () => {
  const tb = createFakeTb({ snapshots: { d1: withConfig() } })
  renderApp(tb, '/pond/d1/cooling')
  await screen.findByText(phrase('แรง 45% · น้ำ 26.4°'))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { cooling_duty_pct: 60 } }, NOW + 1000)))
  expect(await screen.findByText(phrase('แรง 60% · น้ำ 26.4°'))).toBeInTheDocument()
})

test('with no relay history the run time is a dash, not 0', async () => {
  renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1/pump')
  const today = await screen.findByRole('region', { name: 'วันนี้' })
  const row = within(today).getByText('เปิดรวม').closest('.kv')!
  await waitFor(() => expect(row).toHaveTextContent('เปิดรวม–'))
})

test('pump screen shows the countdown ring for the ON phase the board sends', async () => {
  renderApp(createFakeTb({ snapshots: { d1: withConfig({ pump_phase: 'ON', pump_countdown_sec: 760, relay1_on: true }) } }), '/pond/d1/pump')
  expect(await screen.findByText('แล้วพักตามรอบ')).toBeInTheDocument()
})

test('pump screen shows no ring and no 0:00 for the OFF phase with nothing left', async () => {
  const { container } = renderApp(
    createFakeTb({ snapshots: { d1: withConfig({ pump_phase: 'OFF', pump_countdown_sec: 0, relay1_on: false }) } }),
    '/pond/d1/pump',
  )
  expect(await screen.findByRole('heading', { name: 'ปั๊มน้ำ' })).toBeInTheDocument()
  expect(await screen.findByText('รอรอบเปิด')).toBeInTheDocument()
  expect(screen.queryByText('แล้วเปิดตามรอบ')).toBeNull()
  expect(container.querySelector('.pring svg')).toBeNull()
  expect(container.querySelector('.pring')?.textContent).not.toContain('0:00')
})

test('pump screen offers the stop button, not start, while a running schedule rests', async () => {
  renderApp(
    createFakeTb({ snapshots: { d1: withConfig({ pump_is_running: true, relay1_on: false, pump_phase: 'OFF', pump_countdown_sec: 60 }) } }),
    '/pond/d1/pump',
  )
  expect(await screen.findByRole('button', { name: 'หยุดปั๊มน้ำ' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'เปิดปั๊มน้ำ' })).toBeNull()
})

test('pump screen offers the stop button during a dry-run wait', async () => {
  renderApp(
    createFakeTb({ snapshots: { d1: withConfig({ pump_is_running: true, relay1_on: false, pump_phase: 'IDLE', dry_run_state: 'wait', dry_run_wait_sec: 120 }) } }),
    '/pond/d1/pump',
  )
  expect(await screen.findByRole('button', { name: 'หยุดปั๊มน้ำ' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'เปิดปั๊มน้ำ' })).toBeNull()
})

test('pump screen has no start button during a dry-run wait with a timed stop, and says when the board retries', async () => {
  renderApp(
    createFakeTb({ snapshots: { d1: withConfig({ relay1_on: false, pump_phase: 'IDLE', pump_resume_sec: 1500, dry_run_state: 'wait', dry_run_wait_sec: 300 }) } }),
    '/pond/d1/pump',
  )
  expect(await screen.findByText((_, el) => el?.classList.contains('mname') === true && /^รอลองใหม่ถึง /.test(el.textContent ?? ''))).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'เปิดปั๊มน้ำ' })).toBeNull()
})

test("the pump timer row on the pump screen opens this pond's own timer settings", async () => {
  renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1/pump')
  const row = await screen.findByRole('link', { name: /ตั้งเวลาปั๊มน้ำ/ })
  expect(row).toHaveAttribute('href', '/settings/d1/pump')
})
