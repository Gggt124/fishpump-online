import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { RpcResult } from '@/tb/client'
import { baselineOf } from '@/pond/commands'
import { runJob } from '@/pond/jobs'
import { createFakeTb, makeSnapshot, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { setReducedMotion } from '@/test/setup'
import { lockedSnapshot, offlineSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = Date.now()

function deferred() {
  let resolve: (r: RpcResult) => void = () => {}
  const promise = new Promise<RpcResult>((r) => (resolve = r))
  return { promise, resolve }
}

const methods = (tb: FakeTb) => tb.rpcCalls.map((c) => c.method)

const pumpSwitch = () => screen.findByRole('switch', { name: 'ปั๊มน้ำ' })

async function openStopSheet() {
  await userEvent.click(await pumpSwitch())
  return screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
}

/** The pond page has no unlock button until the pump page is rebuilt (Task 9): start the job as that button will,
 *  then open its waiting page. */
async function unlockPage(tb: FakeTb) {
  runJob((m, p) => tb.rpc('d1', m, p), 'd1', 'unlock', baselineOf(tb.snapshots.d1))
  const r = renderApp(tb, '/pond/d1/working/unlock')
  return r
}

test('stop sheet sends one rpc and shows the toast only after ok', async () => {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  const d = deferred()
  tb.onRpc('pump.control', () => d.promise)
  renderApp(tb, '/pond/d1')
  const sheet = await openStopSheet()
  expect(within(sheet).getByText(phrase('ครบเวลาแล้ว ปั๊มกลับมาทำงานตามรอบเอง'))).toBeInTheDocument()
  await userEvent.click(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
  expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'pump.control', params: { system: 'water', action: 'stop', resume_after_min: 30 } }])
  // waiting for the board: the sheet is gone and the switch says it is busy
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await pumpSwitch()).toHaveAttribute('aria-busy', 'true')
  expect(screen.queryByText(/หยุดปั๊มน้ำแล้ว/)).toBeNull()
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  expect(await screen.findByText(phrase(/^หยุดปั๊มน้ำแล้ว จะเปิดเองเวลา \d\d:\d\d น\.$/))).toBeInTheDocument()
})

test('choosing 1 hour sends 60 minutes', async () => {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  renderApp(tb, '/pond/d1')
  const sheet = await openStopSheet()
  await userEvent.click(within(sheet).getByRole('radio', { name: /^1 ชั่วโมง/ }))
  expect(tb.rpcCalls[0].params).toEqual({ system: 'water', action: 'stop', resume_after_min: 60 })
})

test('timeout sends one rpc only', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
    tb.onRpc('pump.control', { ok: false, error: 'no_reply', reply: null })
    renderApp(tb, '/pond/d1')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.click(await pumpSwitch())
    const sheet = await screen.findByRole('dialog')
    await user.click(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง')
    expect(await pumpSwitch()).toBeChecked()
    await act(async () => {
      vi.advanceTimersByTime(60_000)
    })
    expect(methods(tb).filter((m) => m === 'pump.control')).toHaveLength(1)
  } finally {
    vi.useRealTimers()
  }
})

test('double tap sends one rpc', async () => {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  const d = deferred()
  tb.onRpc('pump.control', () => d.promise)
  renderApp(tb, '/pond/d1')
  const sheet = await openStopSheet()
  await userEvent.dblClick(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
  expect(methods(tb)).toEqual(['pump.control'])
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
})

test('older boards get only the until-started choice', async () => {
  const s = okSnapshot(NOW)
  s.client.contract_version = { ts: NOW, value: 1 }
  const tb = createFakeTb({ snapshots: { d1: s } })
  renderApp(tb, '/pond/d1')
  const sheet = await openStopSheet()
  expect(within(sheet).queryByRole('radio', { name: /^30 นาที/ })).toBeNull()
  expect(within(sheet).getByText(phrase('บอร์ดรุ่นนี้ยังตั้งเวลาเปิดกลับไม่ได้'))).toBeInTheDocument()
  await userEvent.click(within(sheet).getByRole('radio', { name: /^จนกว่าจะสั่งเปิด/ }))
  expect(tb.rpcCalls[0].method).toBe('pump.stop')
  expect(await screen.findByText(phrase('หยุดปั๊มน้ำแล้ว'))).toBeInTheDocument()
})

test('closing the stop sheet without choosing sends nothing', async () => {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  renderApp(tb, '/pond/d1')
  const sheet = await openStopSheet()
  expect(sheet).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(tb.rpcCalls).toHaveLength(0)
})

const stopped = () => okSnapshot(NOW, { relay1_on: false, pump_phase: 'IDLE', flow_on: false })

test('start goes to the working screen and waits for the reply', async () => {
  setReducedMotion(true)
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  const d = deferred()
  tb.onRpc('pump.start', () => d.promise)
  renderApp(tb, '/pond/d1')
  await userEvent.click(await pumpSwitch())
  expect(await screen.findByRole('heading', { name: 'เปิดปั๊มน้ำ' })).toBeInTheDocument()
  expect(screen.getByText('ส่งคำสั่งเปิดปั๊มถึงบอร์ดแล้ว').closest('li')).toHaveClass('now')
  expect(methods(tb)).toEqual(['pump.start'])
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  await waitFor(() => expect(screen.getByText('ส่งคำสั่งเปิดปั๊มถึงบอร์ดแล้ว').closest('li')).toHaveClass('done'))
  expect(screen.getByText('เช็กว่าน้ำไหลผ่านปั๊ม').closest('li')).toHaveClass('now')
  act(() => tb.push('d1', makeSnapshot({ telemetry: { flow_on: true, relay1_on: true } }, NOW)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มน้ำทำงานแล้ว น้ำไหลปกติ' })).toBeInTheDocument()
  expect(methods(tb)).toEqual(['pump.start'])
})

test('a refused start shows the reason in Thai', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  tb.onRpc('pump.start', { ok: false, error: 'dry_run_waiting', reply: { ok: false, error: 'dry_run_waiting' } })
  renderApp(tb, '/pond/d1')
  await userEvent.click(await pumpSwitch())
  expect(await screen.findByText('ปั๊มกำลังรอลองใหม่เอง รอให้ครบเวลาก่อน')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).toBeInTheDocument()
})

test('unlock runs ack then start then waits for flow', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 4 }, { rule_id: 65001, dry_run: { state: 'locked' } }] } })
  await unlockPage(tb)
  expect(await screen.findByRole('heading', { name: 'ปลดล็อกปั๊มน้ำ' })).toBeInTheDocument()
  await waitFor(() => expect(methods(tb)).toEqual(['alarms.status', 'alarms.ack', 'pump.start']))
  expect(tb.rpcCalls[1].params).toEqual({ id: 65001 })
  expect(screen.getByText('บ่อหน้าบ้าน · ใช้เวลาไม่เกิน 25 วินาที')).toBeInTheDocument()
  act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'monitor', flow_on: true } }, NOW)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มน้ำทำงานแล้ว น้ำไหลปกติ' })).toBeInTheDocument()
})

test('unlock fails when dry_run_state returns to waiting', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 65001, dry_run: {} }] } })
  await unlockPage(tb)
  await waitFor(() => expect(methods(tb)).toContain('pump.start'))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'wait', flow_on: false } }, NOW)))
  expect(await screen.findByText('น้ำยังไม่ไหล บอร์ดหยุดปั๊มเองแล้ว ตรวจท่อและกรองอีกครั้ง')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'กลับไปหน้าบ่อ' })).toBeInTheDocument()
})

test('the toast "เปิดเลย" starts the pump through the working screen', async () => {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  renderApp(tb, '/pond/d1')
  const sheet = await openStopSheet()
  await userEvent.click(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดเลย' }))
  expect(await screen.findByRole('heading', { name: 'เปิดปั๊มน้ำ' })).toBeInTheDocument()
  await waitFor(() => expect(methods(tb)).toEqual(['pump.control', 'pump.start']))
})

test('a working page with nothing pending says so', async () => {
  renderApp(createFakeTb({ snapshots: { d1: okSnapshot(NOW) } }), '/pond/d1/working/start')
  expect(await screen.findByText('ไม่มีคำสั่งที่กำลังรอ')).toBeInTheDocument()
})

test('commands are disabled while offline', async () => {
  const tb = createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } })
  renderApp(tb, '/pond/d1')
  await screen.findByText(phrase('บอร์ดไม่ตอบ'))
  expect(await pumpSwitch()).toBeDisabled()
  await userEvent.click(await pumpSwitch())
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(tb.rpcCalls).toHaveLength(0)
})

test('leaving the waiting screen and starting again sends a second start and waits for new flow', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1')
  await userEvent.click(await pumpSwitch())
  await waitFor(() => expect(methods(tb)).toEqual(['pump.start']))
  await userEvent.click(screen.getByRole('link', { name: 'กลับ' }))
  // the board ran, then was stopped again; its flow went true and then false
  act(() => tb.push('d1', makeSnapshot({ telemetry: { flow_on: true, relay1_on: true } }, NOW)))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { flow_on: false, relay1_on: false, pump_phase: 'IDLE' } }, NOW + 1000)))
  await userEvent.click(await pumpSwitch())
  await waitFor(() => expect(methods(tb)).toEqual(['pump.start', 'pump.start']))
  expect(screen.queryByRole('heading', { name: 'ปั๊มน้ำทำงานแล้ว น้ำไหลปกติ' })).toBeNull()
})

const running = { relay1_on: true, pump_phase: 'ON', dry_run_state: 'monitor', flow_on: false }
const rested = { relay1_on: false, pump_phase: 'OFF', dry_run_state: 'monitor', flow_on: false }

test('a start that rests on the board schedule says the pump opened but no water was seen', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1')
  await userEvent.click(await pumpSwitch())
  await waitFor(() => expect(methods(tb)).toEqual(['pump.start']))
  expect(await screen.findByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
  act(() => tb.push('d1', makeSnapshot({ telemetry: running }, NOW + 1_000)))
  act(() => tb.push('d1', makeSnapshot({ telemetry: rested }, NOW + 20_000)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มเปิดแล้ว แต่ยังไม่เห็นน้ำไหล' })).toBeInTheDocument()
  expect(screen.getByText('ปั๊มพักตามรอบก่อนเห็นน้ำไหล ถ้ารอบหน้าน้ำยังไม่ไหล บอร์ดจะหยุดปั๊มเอง ตรวจท่อและกรองไว้ก่อน')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).toBeNull()
  expect(screen.queryByText('ยังไม่เห็นผลจากบอร์ด ดูสถานะปั๊มที่หน้าบ่อ')).toBeNull()
  expect(screen.getByRole('link', { name: 'กลับไปหน้าบ่อ' })).toBeInTheDocument()
})

test('an unlock that rests on the board schedule says the same, and its page says it is unlocking', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 65001, dry_run: {} }] } })
  await unlockPage(tb)
  await waitFor(() => expect(methods(tb)).toContain('pump.start'))
  expect(await screen.findByRole('heading', { name: 'กำลังปลดล็อกปั๊มน้ำ' })).toBeInTheDocument()
  act(() => tb.push('d1', makeSnapshot({ telemetry: running }, NOW + 1_000)))
  act(() => tb.push('d1', makeSnapshot({ telemetry: rested }, NOW + 20_000)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มเปิดแล้ว แต่ยังไม่เห็นน้ำไหล' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).toBeNull()
})

test('a rest sample that arrives before the pump was seen on does not end the job', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 65001, dry_run: {} }] } })
  await unlockPage(tb)
  await waitFor(() => expect(methods(tb)).toContain('pump.start'))
  // the ack turned locked into monitor; the relay is still off and the phase still OFF
  act(() => tb.push('d1', makeSnapshot({ telemetry: rested }, NOW + 3_000)))
  expect(await screen.findByRole('heading', { name: 'กำลังปลดล็อกปั๊มน้ำ' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'ปั๊มเปิดแล้ว แต่ยังไม่เห็นน้ำไหล' })).toBeNull()
  act(() => tb.push('d1', makeSnapshot({ telemetry: { pump_phase: 'ON', relay1_on: true } }, NOW + 4_000)))
  act(() => tb.push('d1', makeSnapshot({ telemetry: rested }, NOW + 24_000)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มเปิดแล้ว แต่ยังไม่เห็นน้ำไหล' })).toBeInTheDocument()
})

test('the "เปิดเลย" toast cannot send a start once the board goes into a dry-run wait (the board refuses it)', async () => {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  renderApp(tb, '/pond/d1')
  const sheet = await openStopSheet()
  await userEvent.click(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
  expect(await screen.findByRole('button', { name: 'เปิดเลย' })).toBeInTheDocument()
  act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'wait', dry_run_wait_sec: 300, pump_resume_sec: 1500, relay1_on: false, pump_phase: 'IDLE' } }, NOW + 1000)))
  await waitFor(() => expect(tb.snapshots.d1.telemetry.dry_run_state?.value).toBe('wait'))
  await userEvent.click(screen.getByRole('button', { name: 'เปิดเลย' }))
  expect(methods(tb).filter((m) => m === 'pump.start')).toHaveLength(0)
  expect(screen.queryByRole('heading', { name: 'เปิดปั๊มน้ำ' })).toBeNull()
})

describe('vibration', () => {
  const vibrate = vi.fn()
  beforeEach(() => {
    vibrate.mockClear()
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate })
  })
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'vibrate')
  })

  test('confirming the stop buzzes once', async () => {
    const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
    renderApp(tb, '/pond/d1')
    const sheet = await openStopSheet()
    expect(vibrate).not.toHaveBeenCalled()
    await userEvent.click(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(30)
  })

  // the unlock button moves to the pump page with Task 9; its two vibration tests move with it
  test.todo('the unlock button buzzes, and not when the user turned vibration off')
  test.todo('the unlock button buzzes when vibration is on')
})
