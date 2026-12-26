import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { RpcResult } from '@/tb/client'
import { baselineOf } from '@/pond/commands'
import { jobKey, runJob, settleFlow } from '@/pond/jobs'
import { createFakeTb, makeSnapshot, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { setReducedMotion, setViewportWidth } from '@/test/setup'
import { lockedSnapshot, offlineSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = Date.now()

function deferred() {
  let resolve: (r: RpcResult) => void = () => {}
  const promise = new Promise<RpcResult>((r) => (resolve = r))
  return { promise, resolve }
}

const methods = (tb: FakeTb) => tb.rpcCalls.map((c) => c.method)

const PUMP_BTN_NAME = /^ปั๊ม.*(ทำงานอยู่|หยุดอยู่|สั่งไม่ได้|ถูกล็อก)|กำลังส่งคำสั่งปั๊มน้ำ/
const pumpBtn = () => screen.findByRole('button', { name: PUMP_BTN_NAME })

async function openStopSheet() {
  await userEvent.click(await pumpBtn())
  return screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
}

const stopButton = () => screen.findByRole('button', { name: 'หยุดปั๊มน้ำ' })

/** The locked pump page, its unlock button pressed: the job starts and the steps page opens. */
async function unlockPage(tb: FakeTb) {
  const r = renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }))
  return r
}

const step = (label: string) => within(screen.getByRole('list', { name: 'ขั้นตอน' })).getByText(phrase(label)).closest('li')

test('stop sheet sends one rpc and shows the toast only after ok', async () => {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  const d = deferred()
  tb.onRpc('pump.control', () => d.promise)
  renderApp(tb, '/pond/d1')
  const sheet = await openStopSheet()
  expect(within(sheet).getByText(phrase('ครบเวลาแล้ว ปั๊มกลับมาทำงานตามรอบเอง'))).toBeInTheDocument()
  await userEvent.click(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
  expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'pump.control', params: { system: 'water', action: 'stop', resume_after_min: 30 } }])
  // waiting for the board: the sheet is gone and the button says it is busy
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await pumpBtn()).toHaveAttribute('aria-busy', 'true')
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
    await user.click(await pumpBtn())
    const sheet = await screen.findByRole('dialog')
    await user.click(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง')
    expect(await pumpBtn()).toHaveAttribute('aria-pressed', 'true')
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
  await userEvent.click(await pumpBtn())
  expect(await screen.findByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
  expect(step('บอร์ดรับ')).toHaveAttribute('data-state', 'now')
  expect(methods(tb)).toEqual(['pump.start'])
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  await waitFor(() => expect(step('บอร์ดรับ')).toHaveAttribute('data-state', 'done'))
  expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now')
  act(() => tb.push('d1', makeSnapshot({ telemetry: { flow_on: true, relay1_on: true } }, NOW)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
  expect(methods(tb)).toEqual(['pump.start'])
})

test('a refused start shows the reason in Thai', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  tb.onRpc('pump.start', { ok: false, error: 'dry_run_waiting', reply: { ok: false, error: 'dry_run_waiting' } })
  renderApp(tb, '/pond/d1')
  await userEvent.click(await pumpBtn())
  expect(await screen.findByText(phrase('ปั๊มกำลังรอลองใหม่เอง รอให้ครบเวลาก่อน'))).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).toBeInTheDocument()
})

test('unlock runs ack then start then waits for flow', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 4 }, { rule_id: 65001, dry_run: { state: 'locked' } }] } })
  await unlockPage(tb)
  expect(await screen.findByRole('heading', { name: 'กำลังปลดล็อกปั๊ม' })).toBeInTheDocument()
  await waitFor(() => expect(methods(tb)).toEqual(['alarms.status', 'alarms.ack', 'pump.start']))
  expect(tb.rpcCalls[1].params).toEqual({ id: 65001 })
  expect(screen.getByText(phrase('บอร์ดทำทีละขั้น หน้านี้แสดงเฉพาะที่บอร์ดตอบมาแล้ว'))).toBeInTheDocument()
  expect(step('เปิดปั๊ม')).toBeInTheDocument()
  act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'monitor', flow_on: true } }, NOW)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
})

test('unlock fails when dry_run_state returns to waiting', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 65001, dry_run: {} }] } })
  await unlockPage(tb)
  await waitFor(() => expect(methods(tb)).toContain('pump.start'))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'wait', flow_on: false } }, NOW)))
  expect(await screen.findByText(phrase('น้ำยังไม่ไหล บอร์ดหยุดปั๊มเองแล้ว ตรวจท่อและกรองอีกครั้ง'))).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'กลับหน้าบ่อ' })).toBeInTheDocument()
})

test('the toast "เปิดเลย" starts the pump through the working screen', async () => {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  renderApp(tb, '/pond/d1')
  const sheet = await openStopSheet()
  await userEvent.click(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดเลย' }))
  expect(await screen.findByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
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
  expect(await pumpBtn()).toBeDisabled()
  await userEvent.click(await pumpBtn())
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(tb.rpcCalls).toHaveLength(0)
})

test('leaving the waiting screen and starting again sends a second start and waits for new flow', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1')
  await userEvent.click(await pumpBtn())
  await waitFor(() => expect(methods(tb)).toEqual(['pump.start']))
  await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
  // the board ran, then was stopped again; its flow went true and then false
  act(() => tb.push('d1', makeSnapshot({ telemetry: { flow_on: true, relay1_on: true } }, NOW)))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { flow_on: false, relay1_on: false, pump_phase: 'IDLE' } }, NOW + 1000)))
  await userEvent.click(await pumpBtn())
  await waitFor(() => expect(methods(tb)).toEqual(['pump.start', 'pump.start']))
  expect(screen.queryByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeNull()
})

const running = { relay1_on: true, pump_phase: 'ON', dry_run_state: 'monitor', flow_on: false }
const rested = { relay1_on: false, pump_phase: 'OFF', dry_run_state: 'monitor', flow_on: false }

test('a start that rests on the board schedule says the pump opened but no water was seen', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1')
  await userEvent.click(await pumpBtn())
  await waitFor(() => expect(methods(tb)).toEqual(['pump.start']))
  expect(await screen.findByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
  act(() => tb.push('d1', makeSnapshot({ telemetry: running }, NOW + 1_000)))
  act(() => tb.push('d1', makeSnapshot({ telemetry: rested }, NOW + 20_000)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มเปิดแล้ว แต่ยังไม่เห็นน้ำไหล' })).toBeInTheDocument()
  expect(screen.getByText(phrase('ปั๊มพักตามรอบก่อนเห็นน้ำไหล ถ้ารอบหน้าน้ำยังไม่ไหล บอร์ดจะหยุดปั๊มเอง ตรวจท่อและกรองไว้ก่อน'))).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).toBeNull()
  expect(screen.queryByText(phrase('ยังไม่เห็นผลจากบอร์ด ดูสถานะปั๊มที่หน้าบ่อ'))).toBeNull()
  expect(screen.getByRole('link', { name: 'กลับหน้าบ่อ' })).toBeInTheDocument()
})

test('an unlock that rests on the board schedule says the same, and its page says it is unlocking', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 65001, dry_run: {} }] } })
  await unlockPage(tb)
  await waitFor(() => expect(methods(tb)).toContain('pump.start'))
  expect(await screen.findByRole('heading', { name: 'กำลังปลดล็อกปั๊ม' })).toBeInTheDocument()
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
  expect(await screen.findByRole('heading', { name: 'กำลังปลดล็อกปั๊ม' })).toBeInTheDocument()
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
  expect(screen.queryByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeNull()
})

// ---- the pump page (doc 3 6.3) and the steps (6.4) ----

const deskLayout = { layout: 'desk' as const }

test('stop sheet on the pump page: each choice sends one stop with its params; closing sends nothing', async () => {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await stopButton())
  expect(await screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(tb.rpcCalls).toHaveLength(0)
  const choices: Array<[RegExp, string, object | undefined]> = [
    [/^15 นาที/, 'pump.control', { system: 'water', action: 'stop', resume_after_min: 15 }],
    [/^30 นาที/, 'pump.control', { system: 'water', action: 'stop', resume_after_min: 30 }],
    [/^1 ชั่วโมง/, 'pump.control', { system: 'water', action: 'stop', resume_after_min: 60 }],
    [/^จนกว่าจะสั่งเปิด/, 'pump.stop', undefined],
  ]
  for (const [name, method, params] of choices) {
    await userEvent.click(await stopButton())
    const sheet = await screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
    await userEvent.click(within(sheet).getByRole('radio', { name }))
    await waitFor(() => expect(tb.rpcCalls.at(-1)).toEqual({ deviceId: 'd1', method, params }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }
  expect(tb.rpcCalls).toHaveLength(4)
})

test('the stop button says it is sending while the board has not answered, and one tap sends one stop', async () => {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  const d = deferred()
  tb.onRpc('pump.control', () => d.promise)
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await stopButton())
  const sheet = await screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
  await userEvent.dblClick(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
  const busy = await screen.findByRole('button', { name: 'กำลังส่งไปที่บอร์ด…' })
  expect(busy).toHaveAttribute('aria-busy', 'true')
  expect(screen.queryByText(/หยุดปั๊มน้ำแล้ว/)).toBeNull()
  expect(methods(tb)).toEqual(['pump.control'])
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
})

test('unlock sends exactly the commands it did before and the card clears', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 65001, dry_run: { state: 'locked' } }] } })
  await unlockPage(tb)
  await waitFor(() => expect(tb.rpcCalls).toEqual([
    { deviceId: 'd1', method: 'alarms.status', params: undefined },
    { deviceId: 'd1', method: 'alarms.ack', params: { id: 65001 } },
    { deviceId: 'd1', method: 'pump.start', params: undefined },
  ]))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'monitor', flow_on: true, relay1_on: true, pump_phase: 'ON' } }, NOW + 1000)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
  expect(screen.getByText(phrase('น้ำไหลผ่านปั๊มปกติ กันเดินแห้งกลับมาเฝ้าแล้ว'))).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'กลับหน้าบ่อ' }))
  // the lock is gone from the pond page and from the pump page
  expect(await pumpBtn()).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByText('ปั๊มถูกล็อก')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'ปั๊มน้ำ' }))
  expect(await stopButton()).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })).toBeNull()
})

test('unlock with a dry-run alarm acks it before the start; with none it only starts', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 4 }, { rule_id: 65001, dry_run: {} }] } })
  const first = await unlockPage(tb)
  await waitFor(() => expect(methods(tb)).toEqual(['alarms.status', 'alarms.ack', 'pump.start']))
  first.unmount()
  const none = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  none.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 4 }] } })
  await unlockPage(none)
  await waitFor(() => expect(methods(none)).toEqual(['alarms.status', 'pump.start']))
})

test('start from the pump page: a double tap sends one start, and relay and flow on show success', async () => {
  setReducedMotion(true)
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.dblClick(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  expect(await screen.findByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
  expect(methods(tb)).toEqual(['pump.start'])
  expect(screen.queryByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeNull()
  act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, flow_on: true, pump_phase: 'ON' } }, NOW + 1000)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
  expect(step('น้ำไหลผ่าน')).toHaveAttribute('data-state', 'done')
  expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'done')
  expect(methods(tb)).toEqual(['pump.start'])
})

test('start with no reply: Toast bad บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง, and nothing says the pump runs', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  tb.onRpc('pump.start', { ok: false, error: 'no_reply', reply: null })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  const toast = document.querySelector('.toasts') as HTMLElement
  expect(await within(toast).findByRole('alert')).toHaveTextContent(/^บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง/)
  expect(screen.getByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).toBeInTheDocument()
  expect(step('ส่งคำสั่ง')).toHaveAttribute('data-state', 'done')
  expect(step('บอร์ดรับ')).toHaveAttribute('data-state', 'failed')
  expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'todo')
  expect(screen.getByText(phrase('ขั้นที่พลาด · บอร์ดรับ'))).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeNull()
  expect(screen.queryByText(/กำลังทำงาน|ปั๊มทำงานแล้ว/)).toBeNull()
})

test('a failed start names the step that failed and offers the shop when its phone is known', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) }, shop: { name: 'ร้านปลาสวย', phone: '02 123 4567' } })
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 65001, dry_run: {} }] } })
  await unlockPage(tb)
  await waitFor(() => expect(methods(tb)).toContain('pump.start'))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'wait', flow_on: false } }, NOW)))
  const card = (await screen.findByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).closest('.jres') as HTMLElement
  expect(within(card).getByText(phrase('ขั้นที่พลาด · รอน้ำขึ้น'))).toBeInTheDocument()
  // a guard trip proves the pump ran, so it is the water that did not come
  expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'done')
  expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'failed')
  expect(await screen.findByRole('link', { name: 'ติดต่อเลย' })).toHaveAttribute('href', '/settings/contact')
})

test('the steps page always says it can be left', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  const d = deferred()
  tb.onRpc('pump.start', () => d.promise)
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  const note = phrase('ออกจากหน้านี้ได้ บอร์ดทำต่อเอง ผลจะขึ้นที่หน้าบ่อและในแจ้งเตือน')
  expect(await screen.findByText(note)).toBeInTheDocument()
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, flow_on: true } }, NOW + 1000)))
  await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })
  expect(screen.getByText(note)).toBeInTheDocument()
})

test('desk: /pond/d1/working/start shows the pump Drawer with the steps where the buttons were', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  const { router } = renderApp(tb, '/pond/d1/pump', deskLayout)
  const dialog = await screen.findByRole('dialog', { name: 'ปั๊มน้ำ' })
  await userEvent.click(within(dialog).getByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  expect(router.state.location.pathname).toBe('/pond/d1/working/start')
  const drawer = await screen.findByRole('dialog', { name: 'ปั๊มน้ำ' })
  expect(within(drawer).getByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
  expect(within(drawer).queryByRole('button', { name: 'เปิดปั๊มน้ำ' })).toBeNull()
  expect(within(drawer).queryByRole('button', { name: 'หยุดปั๊มน้ำ' })).toBeNull()
  // still the pump page around the steps: its ring and today's numbers
  expect(within(drawer).getByRole('img', { name: /เวลาที่เหลือของรอบ|ไม่มีเวลานับ/ })).toBeInTheDocument()
  expect(within(drawer).getByRole('region', { name: 'วันนี้' })).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/d1'))
})

test('desk: a deep link to the unlock steps opens the same Drawer', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  runJob((m, p) => tb.rpc('d1', m, p), 'd1', 'unlock', baselineOf(tb.snapshots.d1))
  renderApp(tb, '/pond/d1/working/unlock', deskLayout)
  const drawer = await screen.findByRole('dialog', { name: 'ปั๊มน้ำ' })
  expect(within(drawer).getByRole('heading', { name: 'กำลังปลดล็อกปั๊ม' })).toBeInTheDocument()
  expect(within(drawer).queryByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })).toBeNull()
})

test('a job in progress survives the window crossing 768 px', async () => {
  setReducedMotion(true)
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  const d = deferred()
  tb.onRpc('pump.start', () => d.promise)
  const { router } = renderApp(tb, '/pond/d1/pump', deskLayout)
  await userEvent.click(within(await screen.findByRole('dialog', { name: 'ปั๊มน้ำ' })).getByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  expect(await screen.findByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
  expect(step('บอร์ดรับ')).toHaveAttribute('data-state', 'now')
  const links = tb.opened('d1')
  // to the phone: the page of its own, the same step in the same state
  act(() => setViewportWidth(390))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(router.state.location.pathname).toBe('/pond/d1/working/start')
  expect(screen.getByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
  expect(step('บอร์ดรับ')).toHaveAttribute('data-state', 'now')
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  await waitFor(() => expect(step('บอร์ดรับ')).toHaveAttribute('data-state', 'done'))
  // and back to the desk: still the same job, and one live link all the way
  act(() => setViewportWidth(1280))
  const drawer = await screen.findByRole('dialog', { name: 'ปั๊มน้ำ' })
  expect(within(drawer).getByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
  expect(step('บอร์ดรับ')).toHaveAttribute('data-state', 'done')
  expect(methods(tb)).toEqual(['pump.start'])
  expect(tb.opened('d1')).toBe(links)
})

test('board goes offline while starting: the steps stop, Note offline replaces the button', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  const d = deferred()
  tb.onRpc('pump.start', () => d.promise)
  renderApp(tb, '/pond/d1/pump', deskLayout)
  await userEvent.click(within(await screen.findByRole('dialog', { name: 'ปั๊มน้ำ' })).getByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  expect(await screen.findByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
  // the board drops off, and its last values still say "flowing": nothing may count that as success
  act(() => tb.push('d1', makeSnapshot({ telemetry: { flow_on: true, relay1_on: true }, server: { active: false } }, NOW + 60_000)))
  const drawer = screen.getByRole('dialog', { name: 'ปั๊มน้ำ' })
  expect(await within(drawer).findByText(phrase('บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'))).toBeInTheDocument()
  expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'paused')
  expect(within(drawer).queryByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeNull()
  expect(within(drawer).queryByRole('button', { name: /เปิดปั๊มน้ำ|หยุดปั๊มน้ำ|ปลดล็อก/ })).toBeNull()
  expect(methods(tb)).toEqual(['pump.start'])
})

test('the pump page has no start or stop button while the board is offline, and says why', async () => {
  const tb = createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } })
  renderApp(tb, '/pond/d1/pump')
  expect(await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'))).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /เปิดปั๊มน้ำ|หยุดปั๊มน้ำ/ })).toBeNull()
  expect(tb.rpcCalls).toHaveLength(0)
})

test('the start steps move one by one: บอร์ดรับ, เปิดปั๊ม, รอน้ำขึ้น, น้ำไหลผ่าน', async () => {
  setReducedMotion(true)
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  const d = deferred()
  tb.onRpc('pump.start', () => d.promise)
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  await screen.findByRole('list', { name: 'ขั้นตอน' })
  const states = () => ['ส่งคำสั่ง', 'บอร์ดรับ', 'เปิดปั๊ม', 'รอน้ำขึ้น', 'น้ำไหลผ่าน'].map((l) => step(l)!.getAttribute('data-state'))
  expect(states()).toEqual(['done', 'now', 'todo', 'todo', 'todo'])
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  await waitFor(() => expect(states()).toEqual(['done', 'done', 'now', 'todo', 'todo']))
  expect(screen.getByText(phrase('ไม่เกิน 25 วินาที'))).toBeInTheDocument()
  act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, pump_phase: 'ON' } }, NOW + 1000)))
  await waitFor(() => expect(states()).toEqual(['done', 'done', 'done', 'now', 'todo']))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { flow_on: true } }, NOW + 2000)))
  await waitFor(() => expect(states()).toEqual(['done', 'done', 'done', 'done', 'done']))
})

test('the unlock steps start with ปลดล็อก', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  const d = deferred()
  tb.onRpc('alarms.status', () => d.promise)
  await unlockPage(tb)
  await screen.findByRole('list', { name: 'ขั้นตอน' })
  expect(step('ปลดล็อก')).toHaveAttribute('data-state', 'now')
  expect(step('ส่งคำสั่ง')).toHaveAttribute('data-state', 'todo')
  await act(async () => d.resolve({ ok: true, reply: { ok: true, active: [] } }))
  await waitFor(() => expect(step('ปลดล็อก')).toHaveAttribute('data-state', 'done'))
  expect(step('ส่งคำสั่ง')).toHaveAttribute('data-state', 'done')
})

test('a timeout after the pump was seen on fails at รอน้ำขึ้น', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, pump_phase: 'ON' } }, NOW + 1000)))
  await waitFor(() => expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'now'))
  act(() => settleFlow(jobKey('d1', 'start'), 'timeout'))
  expect(await screen.findByText(phrase('ขั้นที่พลาด · รอน้ำขึ้น'))).toBeInTheDocument()
  expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'done')
  expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'failed')
})

test('a timeout when the pump was never seen on fails at เปิดปั๊ม', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
  act(() => settleFlow(jobKey('d1', 'start'), 'timeout'))
  expect(await screen.findByText(phrase('ขั้นที่พลาด · เปิดปั๊ม'))).toBeInTheDocument()
  expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'todo')
})

test('the start button waits while a start is out, even when the page did not change: one tap sends one start', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  const d = deferred()
  tb.onRpc('pump.start', () => d.promise)
  const { router } = renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  await screen.findByRole('list', { name: 'ขั้นตอน' })
  // back on the pump page while the first start is still out
  await act(async () => { await router.navigate('/pond/d1/pump') })
  const busy = await screen.findByRole('button', { name: 'กำลังส่งไปที่บอร์ด…' })
  expect(busy).toHaveAttribute('aria-busy', 'true')
  await userEvent.click(busy)
  expect(methods(tb)).toEqual(['pump.start'])
  expect(router.state.location.pathname).toBe('/pond/d1/pump')
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
})

test('a timeout after a gap in the watching names no step and ends ไม่ทราบผล', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
  // the board goes quiet for a while and comes back: whether the pump opened in between is unknown
  act(() => tb.push('d1', makeSnapshot({ server: { active: false } }, NOW + 1000)))
  await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'))
  act(() => tb.push('d1', makeSnapshot({ server: { active: true } }, NOW + 2000)))
  await waitFor(() => expect(screen.queryByText(phrase('บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'))).toBeNull())
  act(() => settleFlow(jobKey('d1', 'start'), 'timeout'))
  // a limit passed over a gap proves nothing: neutral, not a failure
  expect(await screen.findByRole('heading', { name: 'ไม่ทราบผล' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).toBeNull()
  expect(screen.queryByText(/ขั้นที่พลาด/)).toBeNull()
  expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'todo')
})

test('a start whose page was left still ends done while the pond is open', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  const { router } = renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
  await act(async () => { await router.navigate('/pond/d1') })
  await pumpBtn()
  act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, pump_phase: 'ON', flow_on: true } }, NOW + 1000)))
  await act(async () => { await router.navigate('/pond/d1/working/start') })
  expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
})

test('a rested start does not tick รอน้ำขึ้น or น้ำไหลผ่าน', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
  act(() => tb.push('d1', makeSnapshot({ telemetry: running }, NOW + 1_000)))
  act(() => tb.push('d1', makeSnapshot({ telemetry: rested }, NOW + 20_000)))
  await screen.findByRole('heading', { name: 'ปั๊มเปิดแล้ว แต่ยังไม่เห็นน้ำไหล' })
  expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'done')
  expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'todo')
  expect(step('น้ำไหลผ่าน')).toHaveAttribute('data-state', 'todo')
})

test('a command that never left the phone fails ส่งคำสั่ง, not บอร์ดรับ', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  tb.onRpc('pump.start', { ok: false, error: 'network', reply: null })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  expect(await screen.findByText(phrase('ขั้นที่พลาด · ส่งคำสั่ง'))).toBeInTheDocument()
  expect(step('ส่งคำสั่ง')).toHaveAttribute('data-state', 'failed')
  expect(step('บอร์ดรับ')).toHaveAttribute('data-state', 'todo')
})

test('a board or ThingsBoard answer that is not an answer fails บอร์ดรับ, not ส่งคำสั่ง', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  tb.onRpc('pump.start', { ok: false, error: 'rpc_failed', reply: null })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  expect(await screen.findByText(phrase('ขั้นที่พลาด · บอร์ดรับ'))).toBeInTheDocument()
  expect(step('ส่งคำสั่ง')).toHaveAttribute('data-state', 'done')
})

test('a timeout after the pump was seen on, with the board silent in between, names no step and ends ไม่ทราบผล', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, pump_phase: 'ON' } }, NOW + 1000)))
  await waitFor(() => expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'now'))
  act(() => tb.push('d1', makeSnapshot({ server: { active: false } }, NOW + 2000)))
  await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'))
  act(() => settleFlow(jobKey('d1', 'start'), 'timeout'))
  expect(await screen.findByRole('heading', { name: 'ไม่ทราบผล' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).toBeNull()
  expect(screen.queryByText(/ขั้นที่พลาด/)).toBeNull()
  // what was proven stays: the pump was seen on; the rest stays to do
  expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'done')
  expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'todo')
})

describe('a start nobody is watching', () => {
  // the start page is left for /alerts (outside the pond) and, by default, the limit (15 + 10 + 60 s) passes
  async function startAndLeave(awayMs = 200_000) {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const tb = createFakeTb({ snapshots: { d1: stopped() } })
    const { router } = renderApp(tb, '/pond/d1/pump')
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
    await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
    await act(async () => { await router.navigate('/alerts') })
    await act(async () => { vi.advanceTimersByTime(awayMs) })
    return { tb, router }
  }
  const back = (router: { navigate: (to: string) => Promise<void> }) => act(async () => { await router.navigate('/pond/d1/working/start') })
  /** what ThingsBoard stored while nobody watched: [ms after NOW, values] */
  const stored = (tb: FakeTb, rows: Array<[number, Record<string, unknown>]>) => {
    const h: Record<string, Array<{ ts: number; value: unknown }>> = {}
    for (const [at, values] of rows) for (const [k, value] of Object.entries(values)) (h[k] ??= []).push({ ts: NOW + at, value })
    tb.histories.d1 = h
  }
  const noFailureShown = () => {
    expect(screen.queryByText(/ขั้นที่พลาด/)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).toBeNull()
    expect(screen.queryByText(phrase('ยังไม่เห็นผลจากบอร์ด ดูสถานะปั๊มที่หน้าบ่อ'))).toBeNull()
  }
  afterEach(() => vi.useRealTimers())

  test('does not time out into a failure; flow seen on return within the start window ends done', async () => {
    // 100 s away: past the 85 s limit (would have timed out if watched), still within limit + 60 s clock slack
    const { tb, router } = await startAndLeave(100_000)
    act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, pump_phase: 'ON', flow_on: true } }, Date.now())))
    await back(router)
    expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
  })

  test('the guard back in wait on return within the start window, with no flow before it, fails at รอน้ำขึ้น', async () => {
    const { tb, router } = await startAndLeave(100_000)
    act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'wait', flow_on: false } }, Date.now())))
    await back(router)
    expect(await screen.findByText(phrase('ขั้นที่พลาด · รอน้ำขึ้น'))).toBeInTheDocument()
  })

  test('flow occurring after limit + slack is ignored and settles as ไม่ทราบผล rather than done', async () => {
    const { tb, router } = await startAndLeave(200_000)
    act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, pump_phase: 'ON', flow_on: true } }, Date.now())))
    await back(router)
    expect(await screen.findByRole('heading', { name: 'ไม่ทราบผล' })).toBeInTheDocument()
    noFailureShown()
  })

  test('back during the rest: the pump ran and water flowed while away, so the start is done', async () => {
    const { tb, router } = await startAndLeave()
    stored(tb, [
      [1_000, { relay1_on: true, pump_phase: 'ON', dry_run_state: 'monitor', flow_on: false }],
      [20_000, { flow_on: true }],
      [60_000, { relay1_on: false, pump_phase: 'OFF', flow_on: false }],
    ])
    act(() => tb.push('d1', makeSnapshot({ telemetry: rested }, Date.now())))
    await back(router)
    expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
    expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'done')
    expect(step('น้ำไหลผ่าน')).toHaveAttribute('data-state', 'done')
    noFailureShown()
  })

  test('water flowed, then much later the guard tripped: the start is done, not failed at รอน้ำขึ้น', async () => {
    const { tb, router } = await startAndLeave()
    stored(tb, [
      [1_000, { relay1_on: true, pump_phase: 'ON', dry_run_state: 'monitor' }],
      [15_000, { flow_on: true }],
      [150_000, { flow_on: false, dry_run_state: 'wait', relay1_on: false }],
    ])
    act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'wait', relay1_on: false, flow_on: false } }, Date.now())))
    await back(router)
    expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
    noFailureShown()
  })

  test('the pump ran with no water and the guard stopped it while away: fails at รอน้ำขึ้น', async () => {
    const { tb, router } = await startAndLeave()
    stored(tb, [
      [1_000, { relay1_on: true, pump_phase: 'ON', dry_run_state: 'monitor', flow_on: false }],
      [26_000, { dry_run_state: 'wait', relay1_on: false }],
    ])
    await back(router)
    expect(await screen.findByText(phrase('ขั้นที่พลาด · รอน้ำขึ้น'))).toBeInTheDocument()
    expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'done')
    expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'failed')
  })

  test('nothing stored after the start and back past the limit: ไม่ทราบผล, nothing failed, no fresh wait', async () => {
    const { router } = await startAndLeave()
    await back(router)
    const result = await screen.findByRole('heading', { name: 'ไม่ทราบผล' })
    expect(result.closest('.jres')).toHaveTextContent('แอปไม่ได้เฝ้าดูตอนบอร์ดทำงาน ดูสถานะปั๊มที่หน้าบ่อ')
    expect(screen.getByRole('link', { name: 'กลับหน้าบ่อ' })).toHaveAttribute('href', '/pond/d1')
    noFailureShown()
    expect(screen.queryByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeNull()
    for (const s of ['บอร์ดรับ', 'เปิดปั๊ม', 'รอน้ำขึ้น', 'น้ำไหลผ่าน']) expect(step(s)).not.toHaveAttribute('data-state', 'failed')
    expect(step('บอร์ดรับ')).toHaveAttribute('data-state', 'done')
    expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'todo')
    expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'todo')
  })

  test('the history read fails on return: ไม่ทราบผล', async () => {
    const { tb, router } = await startAndLeave()
    tb.history = async () => { throw new Error('ThingsBoard is down') }
    await back(router)
    expect(await screen.findByRole('heading', { name: 'ไม่ทราบผล' })).toBeInTheDocument()
    noFailureShown()
  })

  test('a short absence is read from history: the wait goes on to the limit counted from the tap, and ends ไม่ทราบผล, not a failed step', async () => {
    const { tb, router } = await startAndLeave(20_000)
    stored(tb, [[1_000, { relay1_on: true, pump_phase: 'ON', dry_run_state: 'monitor', flow_on: false }]])
    await back(router)
    await waitFor(() => expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'now'))
    expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'done')
    // 20 s away + 50 s: the 85 s limit has not passed
    await act(async () => { vi.advanceTimersByTime(50_000) })
    expect(screen.getByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
    await act(async () => { vi.advanceTimersByTime(20_000) })
    expect(await screen.findByRole('heading', { name: 'ไม่ทราบผล' })).toBeInTheDocument()
    noFailureShown()
    expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'done')
  })

  test('a short absence, then water seen live: done', async () => {
    const { tb, router } = await startAndLeave(20_000)
    await back(router)
    await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
    act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, pump_phase: 'ON', flow_on: true } }, Date.now())))
    expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
  })
})

test('board reconnect while watched replays history from baseline before judging live state', async () => {
  const tb = createFakeTb({ snapshots: { d1: stopped() } })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
  // pump turns on, then the board goes offline (marks a gap)
  act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, pump_phase: 'ON', dry_run_state: 'monitor' } }, NOW + 1_000)))
  await waitFor(() => expect(step('รอน้ำขึ้น')).toHaveAttribute('data-state', 'now'))
  act(() => tb.push('d1', makeSnapshot({ server: { active: false } }, NOW + 2_000)))
  await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'))
  // while offline, water flowed before a later trip; at reconnect, live state already shows wait
  tb.histories.d1 = {
    relay1_on: [{ ts: NOW + 1_000, value: true }, { ts: NOW + 50_000, value: false }],
    pump_phase: [{ ts: NOW + 1_000, value: 'ON' }],
    flow_on: [{ ts: NOW + 15_000, value: true }, { ts: NOW + 50_000, value: false }],
    dry_run_state: [{ ts: NOW + 50_000, value: 'wait' }],
  }
  act(() => tb.push('d1', makeSnapshot({ server: { active: true }, telemetry: { dry_run_state: 'wait', flow_on: false, relay1_on: false } }, NOW + 50_000)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
  expect(screen.queryByText(/ขั้นที่พลาด/)).toBeNull()
})

test('unlock refreshes baseline right before pump.start so a 30 s locked resend during ack is not treated as stopped_again', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  const ack = deferred()
  tb.onRpc('alarms.ack', () => ack.promise)
  tb.onRpc('alarms.status', { ok: true, reply: { ok: true, active: [{ rule_id: 65001, dry_run: { state: 'locked' } }] } })
  renderApp(tb, '/pond/d1/pump')
  await userEvent.click(await screen.findByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }))
  await waitFor(() => expect(step('ปลดล็อก')).toHaveAttribute('data-state', 'now'))
  // periodic 30 s resend of locked arrives while alarms.ack is still in flight
  act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'locked', flow_on: false, relay1_on: false } }, NOW + 5_000)))
  await act(async () => ack.resolve({ ok: true, reply: { ok: true } }))
  await waitFor(() => expect(step('เปิดปั๊ม')).toHaveAttribute('data-state', 'now'))
  expect(screen.queryByRole('heading', { name: 'ยังเปิดปั๊มไม่ได้' })).toBeNull()
  // now the pump starts and water flows
  act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, pump_phase: 'ON', dry_run_state: 'monitor', flow_on: true } }, NOW + 6_000)))
  expect(await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeInTheDocument()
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

  test('the unlock button buzzes when vibration is on', async () => {
    const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
    renderApp(tb, '/pond/d1/pump')
    await userEvent.click(await screen.findByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }))
    expect(vibrate).toHaveBeenCalledWith(30)
  })

  test('the unlock button does not buzz when the user turned vibration off', async () => {
    const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
    tb.settings = { fishpump: { vibrate: false } }
    let settled!: Promise<unknown>
    const ask = tb.userSettings
    tb.userSettings = () => (settled = ask())
    renderApp(tb, '/pond/d1/pump')
    const unlock = await screen.findByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })
    await waitFor(() => expect(settled).toBeDefined())
    await settled
    await act(async () => {})
    await userEvent.click(unlock)
    expect(vibrate).not.toHaveBeenCalled()
  })
})
