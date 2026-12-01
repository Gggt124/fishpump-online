import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { RpcResult } from '@/tb/client'
import { createFakeTb, makeSnapshot, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { PUMP_CFG } from '@/test/pumpCfg'
import { renderApp } from '@/test/renderApp'
import { lockedSnapshot, noDataSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = Date.now()
const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'

function snapshot(cfg: Record<string, unknown> | null = PUMP_CFG, opts: { active?: boolean; set?: number } = {}) {
  const base = okSnapshot(NOW)
  const extra = makeSnapshot({ client: cfg ? { cfg_pump: cfg } : {}, telemetry: { pump_active_set: opts.set ?? 1 } }, NOW - 3000)
  return {
    telemetry: { ...base.telemetry, ...extra.telemetry },
    client: { ...base.client, ...extra.client },
    server: { active: { ts: NOW, value: opts.active ?? true } },
  }
}

async function open(tb: FakeTb) {
  renderApp(tb, '/settings/d1/pump')
  await screen.findByRole('heading', { level: 1, name: 'ตั้งเวลาปั๊มน้ำ' })
}

const card = (name: string) => screen.getByRole('heading', { level: 2, name: new RegExp(name) }).closest('section') as HTMLElement
const save = () => screen.getByRole('button', { name: /^(บันทึก|กำลังบันทึก)/ })

function deferred() {
  let resolve: (r: RpcResult) => void = () => {}
  const promise = new Promise<RpcResult>((r) => (resolve = r))
  return { promise, resolve }
}

test('the screen shows both timer sets, the wash timer and the one in use', async () => {
  await open(createFakeTb({ snapshots: { d1: snapshot(PUMP_CFG, { set: 2 }) } }))
  expect(screen.getByRole('link', { name: 'กลับไปตั้งค่า' })).toHaveAttribute('href', '/settings')
  expect(screen.getByText(phrase('ปั๊มเปิดแล้วพักสลับกันไปเรื่อยๆ บอร์ดเลือกชุดเวลาเองตามระดับน้ำที่ลูกลอยวัดได้'))).toBeInTheDocument()
  expect(within(card('ชุดเวลา 1')).getByText(phrase('ใช้ตอนลูกลอยอยู่ล่าง'))).toBeInTheDocument()
  expect(within(card('ชุดเวลา 2')).getByText(phrase('ใช้ตอนลูกลอยยกขึ้น · ใช้อยู่ตอนนี้'))).toBeInTheDocument()
  expect(within(card('ชุดเวลา 1')).getByRole('group', { name: 'ชุดเวลา 1 เปิด' })).toHaveTextContent('30 นาที')
  expect(within(card('ชุดเวลา 2')).getByRole('group', { name: 'ชุดเวลา 2 พัก' })).toHaveTextContent('50 นาที')
  expect(within(card('ชุดเวลา 1')).getByRole('radio', { name: 'เปิดปั๊ม' })).toBeChecked()
  expect(within(card('ชุดเวลา 2')).getByRole('radio', { name: 'พักก่อน' })).toBeChecked()
  expect(within(card('ล้างกรอง')).getByRole('group', { name: 'ล้างนาน' })).toHaveTextContent('2 นาที')
  expect(within(card('ล้างกรอง')).getByRole('group', { name: 'เว้นระหว่างรอบ' })).toHaveTextContent('4 ชม.')
  expect(screen.getByRole('switch', { name: 'เริ่มทำงานเองเมื่อไฟกลับมา' })).toBeChecked()
  expect(screen.getByText(phrase('ปั๊มน้ำเริ่มรอบใหม่เองหลังไฟกลับมา'))).toBeInTheDocument()
  expect(screen.getByText(phrase('ตั้งได้ตั้งแต่ 5 วินาทีถึง 24 ชั่วโมง ถ้าเปิดสั้นเกินไป น้ำอาจหมุนเวียนไม่พอ'))).toBeInTheDocument()
  expect(screen.getByText(phrase('บอร์ดใช้ค่าใหม่ทันทีหลังบันทึก'))).toBeInTheDocument()
  expect(save()).toBeDisabled()
})

test('a board without a wash timer has no wash card', async () => {
  const cfg: Record<string, unknown> = { ...PUMP_CFG }
  delete cfg.wash_on
  delete cfg.wash_off
  await open(createFakeTb({ snapshots: { d1: snapshot(cfg) } }))
  expect(screen.queryByRole('heading', { name: 'ล้างกรอง' })).toBeNull()
})

test('no cfg_pump means no save', async () => {
  const tb = createFakeTb({ snapshots: { d1: noDataSnapshot(NOW) } })
  await open(tb)
  expect(await screen.findByText(phrase(MISSING))).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: /เปิด/ })).toBeNull()
  expect(save()).toBeDisabled()
  expect(tb.rpcCalls).toEqual([])
})

test('a stored timer outside 5 s to 24 h is not called missing, and cannot be saved', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot({ ...PUMP_CFG, water_set1_on: 2 }) } })
  await open(tb)
  expect(await screen.findByText(phrase('ค่าในบอร์ดอยู่นอกช่วงที่แอปแก้ได้ โทรหาช่าง'))).toBeInTheDocument()
  expect(screen.queryByText(phrase(MISSING))).toBeNull()
  expect(save()).toBeDisabled()
  expect(tb.rpcCalls).toEqual([])
})

test('a partial cfg_pump means no save either', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot({ water_set1_on: 1800, water_set1_off: 1800 }) } })
  await open(tb)
  expect(await screen.findByText(phrase(MISSING))).toBeInTheDocument()
  expect(save()).toBeDisabled()
})

test('steps move along the ladder and save sends the changed form with the stored polarity', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot({ ...PUMP_CFG, relay1_polarity: 'active_high' }) } })
  await open(tb)
  await userEvent.click(within(card('ชุดเวลา 1')).getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }))
  expect(within(card('ชุดเวลา 1')).getByRole('group', { name: 'ชุดเวลา 1 เปิด' })).toHaveTextContent('45 นาที')
  await userEvent.click(within(card('ชุดเวลา 2')).getByRole('radio', { name: 'เปิดปั๊ม' }))
  await userEvent.click(screen.getByRole('switch', { name: 'เริ่มทำงานเองเมื่อไฟกลับมา' }))
  await userEvent.click(save())
  expect(tb.rpcCalls).toEqual([
    {
      deviceId: 'd1',
      method: 'pump.config.set',
      params: {
        water_set1_on: 2700, water_set1_off: 1800, water_set2_on: 600, water_set2_off: 3000,
        water_set1_start_phase: 'on', water_set2_start_phase: 'on', water_auto_start: false,
        relay1_polarity: 'active_high', wash_on: 120, wash_off: 14400, wash_auto_start: true, wash_start_phase: 'off', min_dwell_sec: 10,
      },
    },
  ])
})

test('the stepper stops at 5 seconds and at 24 hours', async () => {
  await open(createFakeTb({ snapshots: { d1: snapshot({ ...PUMP_CFG, water_set1_on: 5, water_set1_off: 86400 }) } }))
  expect(screen.getByRole('button', { name: 'ลดชุดเวลา 1 เปิด' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'เพิ่มชุดเวลา 1 พัก' })).toBeDisabled()
  expect(screen.getByRole('group', { name: 'ชุดเวลา 1 เปิด' })).toHaveTextContent('5 วินาที')
  expect(screen.getByRole('group', { name: 'ชุดเวลา 1 พัก' })).toHaveTextContent('24 ชม.')
})

test('durations follow the board value, in seconds when they are short', async () => {
  await open(createFakeTb({ snapshots: { d1: snapshot({ ...PUMP_CFG, water_set1_on: 20, water_set1_off: 20 }) } }))
  expect(screen.getByRole('group', { name: 'ชุดเวลา 1 เปิด' })).toHaveTextContent('20 วินาที')
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }))
  expect(screen.getByRole('group', { name: 'ชุดเวลา 1 เปิด' })).toHaveTextContent('30 วินาที')
})

test('changing a value back leaves nothing to save', async () => {
  await open(createFakeTb({ snapshots: { d1: snapshot() } }))
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }))
  expect(save()).toBeEnabled()
  await userEvent.click(screen.getByRole('button', { name: 'ลดชุดเวลา 1 เปิด' }))
  expect(save()).toBeDisabled()
})

test('double tap on save sends one rpc and the button says it is saving', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  const d = deferred()
  tb.onRpc('pump.config.set', () => d.promise)
  await open(tb)
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }))
  await userEvent.dblClick(save())
  expect(tb.rpcCalls).toHaveLength(1)
  expect(screen.getByRole('button', { name: /กำลังบันทึก…/ })).toBeDisabled()
  expect(screen.queryByText('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว')).toBeNull()
  await act(async () => d.resolve({ ok: true, reply: { ok: true, ...PUMP_CFG, water_set1_on: 2700 } }))
  expect(tb.rpcCalls).toHaveLength(1)
})

test('ok resets the form to the board reply and shows the toast', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  // the board answers with a value of its own, not what was sent
  tb.onRpc('pump.config.set', { ok: true, reply: { ok: true, ...PUMP_CFG, water_set1_on: 900, status: { running: true } } })
  await open(tb)
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }))
  await userEvent.click(save())
  expect(await screen.findByText('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว')).toBeInTheDocument()
  expect(screen.getByRole('group', { name: 'ชุดเวลา 1 เปิด' })).toHaveTextContent('15 นาที')
  expect(save()).toBeDisabled()
  expect(screen.queryByText(/ยังไม่ได้บันทึก/)).toBeNull()
})

test('an error says not saved with the reason, keeps the edits and does not resend', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  tb.onRpc('pump.config.set', { ok: false, error: 'settings_save_failed', reply: null })
  await open(tb)
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }))
  await userEvent.click(save())
  const note = await screen.findByRole('alert')
  expect(note).toHaveTextContent('ยังไม่ได้บันทึก')
  expect(note).toHaveTextContent('บอร์ดบันทึกค่าไม่สำเร็จ ลองใหม่อีกครั้ง')
  expect(screen.queryByText('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว')).toBeNull()
  expect(screen.getByRole('group', { name: 'ชุดเวลา 1 เปิด' })).toHaveTextContent('45 นาที')
  expect(save()).toBeEnabled()
  await new Promise((r) => setTimeout(r, 50))
  expect(tb.rpcCalls).toHaveLength(1)
})

test('a new cfg_pump while editing does not overwrite the edits', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  await open(tb)
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }))
  act(() => {
    tb.push('d1', makeSnapshot({ client: { cfg_pump: { ...PUMP_CFG, water_set1_on: 300, water_set2_on: 300 } } }, NOW))
  })
  expect(screen.getByRole('group', { name: 'ชุดเวลา 1 เปิด' })).toHaveTextContent('45 นาที')
  // what the user has not touched follows the board
  await waitFor(() => expect(screen.getByRole('group', { name: 'ชุดเวลา 2 เปิด' })).toHaveTextContent('5 นาที'))
})

test('save is disabled while the pond is offline', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot(PUMP_CFG, { active: false }) } })
  await open(tb)
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }))
  expect(screen.getByText(phrase('ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'))).toBeInTheDocument()
  expect(save()).toBeDisabled()
  expect(tb.rpcCalls).toEqual([])
})

test('pump timer screen has no axe violations', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  const { container } = renderApp(tb, '/settings/d1/pump')
  await screen.findByRole('heading', { level: 1, name: 'ตั้งเวลาปั๊มน้ำ' })
  expect(await axe(container)).toHaveNoViolations()
})

function twoPonds() {
  return createFakeTb({
    snapshots: { d1: snapshot(PUMP_CFG), d2: lockedSnapshot(NOW) },
    alarms: { d1: [], d2: [] },
    ponds: [
      { id: 'd1', name: 'pond-1', label: 'บ่อหน้าบ้าน' },
      { id: 'd2', name: 'pond-2', label: 'บ่อหลังบ้าน' },
    ],
  })
}

test('with another pond in danger, the settings can still be opened for the healthy pond and the save goes to it', async () => {
  const tb = twoPonds()
  renderApp(tb, '/settings')
  // the pond in danger is shown first
  await screen.findByRole('button', { name: /บ่อหลังบ้าน มี 2 บ่อ/ })
  await userEvent.click(screen.getByRole('button', { name: /บ่อหลังบ้าน มี 2 บ่อ/ }))
  await userEvent.click(await screen.findByRole('link', { name: /บ่อหน้าบ้าน/ }))
  await waitFor(() => expect(screen.getByRole('link', { name: /ตั้งเวลาปั๊มน้ำ/ })).toHaveAttribute('href', '/settings/d1/pump'))
  await userEvent.click(screen.getByRole('link', { name: /ตั้งเวลาปั๊มน้ำ/ }))
  await screen.findByRole('heading', { level: 1, name: 'ตั้งเวลาปั๊มน้ำ' })
  expect(screen.getByText('บ่อหน้าบ้าน')).toBeInTheDocument()
  await userEvent.click(await screen.findByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }))
  await userEvent.click(save())
  await waitFor(() => expect(tb.rpcCalls).toHaveLength(1))
  expect(tb.rpcCalls[0]).toMatchObject({ deviceId: 'd1', method: 'pump.config.set' })
})

test('the pond of a settings address is the one the screen names and writes to, even when another is in danger', async () => {
  const tb = twoPonds()
  renderApp(tb, '/settings/d2/pump')
  await screen.findByRole('heading', { level: 1, name: 'ตั้งเวลาปั๊มน้ำ' })
  expect(screen.getByText('บ่อหลังบ้าน')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'กลับไปตั้งค่า' }))
  // coming back keeps the pond that was being set up
  expect(await screen.findByRole('button', { name: /บ่อหลังบ้าน มี 2 บ่อ/ })).toBeInTheDocument()
})

test('an address with a pond the account does not have shows not found and sends nothing', async () => {
  const tb = twoPonds()
  renderApp(tb, '/settings/nope/pump')
  expect(await screen.findByRole('heading', { name: 'ไม่พบบ่อนี้ในบัญชี' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^(บันทึก|กำลังบันทึก)/ })).toBeNull()
  expect(tb.rpcCalls).toEqual([])
})

test.each(['pump', 'safe', 'guard', 'wifi'])('the old /settings/%s address goes to the settings home', async (kind) => {
  renderApp(twoPonds(), `/settings/${kind}`)
  expect(await screen.findByRole('heading', { level: 1, name: 'ตั้งค่า' })).toBeInTheDocument()
})
