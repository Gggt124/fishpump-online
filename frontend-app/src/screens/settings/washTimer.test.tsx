import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { RpcResult } from '@/tb/client'
import { createFakeTb, makeSnapshot, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { PUMP_CFG } from '@/test/pumpCfg'
import { renderApp } from '@/test/renderApp'
import { okSnapshot } from '@/test/snapshots'

const NOW = Date.now()
const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'
const OUT_OF_RANGE = 'ค่าเวลาล้างกรองในบอร์ดอยู่นอกช่วงที่แอปรองรับ (5 วินาที–24 ชม.) แจ้งช่างให้ตรวจการตั้งค่าบนบอร์ด'

function snapshot(cfg: Record<string, unknown> | null = PUMP_CFG, opts: { active?: boolean } = {}) {
  const base = okSnapshot(NOW)
  const extra = makeSnapshot({ client: cfg ? { cfg_pump: cfg } : {} }, NOW - 3000)
  return {
    telemetry: { ...base.telemetry, ...extra.telemetry },
    client: { ...base.client, ...extra.client },
    server: { active: { ts: NOW, value: opts.active ?? true } },
  }
}

async function open(tb: FakeTb, layout: 'phone' | 'narrow' | 'desk' = 'phone') {
  const res = renderApp(tb, '/settings/d1/wash', { layout })
  await screen.findByText(phrase('บอร์ดเปิดรีเลย์ล้างกรองตามเวลานี้ วนไปเรื่อยๆ แยกจากปั๊มน้ำ'))
  await waitFor(() => expect(document.querySelector('.skel')).toBeNull())
  return res
}

const save = () => screen.getByRole('button', { name: /^(บันทึกลงบอร์ด|กำลังส่งไปที่บอร์ด)/ })
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))

function deferred() {
  let resolve: (r: RpcResult) => void = () => {}
  const promise = new Promise<RpcResult>((r) => (resolve = r))
  return { promise, resolve }
}

test('shows wash durations, start phase, auto-start switch, and live summary', async () => {
  await open(createFakeTb({ snapshots: { d1: snapshot() } }))
  expect(screen.getByRole('heading', { level: 1, name: 'ตั้งเวลาล้างกรอง' })).toBeInTheDocument()
  const card = screen.getByRole('region', { name: 'รอบล้างกรอง' })
  expect(within(card).getByRole('group', { name: 'เวลาล้าง' })).toHaveTextContent('2 นาที')
  expect(within(card).getByRole('group', { name: 'เวลาเว้น' })).toHaveTextContent('4 ชม.')
  expect(within(card).getByRole('radio', { name: 'ล้างก่อน' })).toHaveAttribute('aria-checked', 'false')
  expect(within(card).getByRole('radio', { name: 'เว้นก่อน' })).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByRole('switch', { name: 'เริ่มรอบเองเมื่อไฟกลับมา' })).toBeChecked()
  expect(screen.getByText(phrase('ล้างครั้งละ 2 นาที ทุก 4 ชั่วโมง · เริ่มด้วยการเว้น 4 ชั่วโมง แล้วค่อยล้าง'))).toBeInTheDocument()
  expect(save()).toBeDisabled()
})

test('steps durations, updates summary, and saves pump.config.set preserving water keys under 511 bytes', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  await open(tb)
  await click('เพิ่มเวลาล้าง') // 120 -> 180 (3 นาที)
  await click('ลดเวลาเว้น') // 14400 -> 10800 (3 ชม.)
  await userEvent.click(screen.getByRole('radio', { name: 'ล้างก่อน' }))
  await userEvent.click(screen.getByRole('switch', { name: 'เริ่มรอบเองเมื่อไฟกลับมา' }))

  expect(screen.getByText(phrase('ล้างครั้งละ 3 นาที ทุก 3 ชั่วโมง · เริ่มด้วยการล้างทันที 3 นาที แล้วเว้น 3 ชั่วโมง'))).toBeInTheDocument()
  await userEvent.click(save())
  await screen.findByText(phrase('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว'))

  expect(tb.rpcCalls).toHaveLength(1)
  expect(tb.rpcCalls[0]).toMatchObject({ deviceId: 'd1', method: 'pump.config.set' })
  const sent = tb.rpcCalls[0].params as Record<string, unknown>
  expect(sent).toMatchObject({
    water_set1_on: 1800,
    water_set1_off: 1800,
    water_set2_on: 600,
    water_set2_off: 3000,
    relay1_polarity: 'active_low',
    wash_on: 180,
    wash_off: 10800,
    wash_start_phase: 'on',
    wash_auto_start: false,
  })
  expect(new TextEncoder().encode(JSON.stringify(sent)).length).toBeLessThanOrEqual(511)
  expect(save()).toBeDisabled()
})

test('double tap sends one rpc and shows busy state; error keeps edits cleanly', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  const d = deferred()
  tb.onRpc('pump.config.set', () => d.promise)
  await open(tb)
  await click('เพิ่มเวลาล้าง')
  await userEvent.click(save())
  await userEvent.click(save())
  expect(tb.rpcCalls).toHaveLength(1)
  expect(save()).toHaveAttribute('aria-disabled', 'true')

  await act(async () => d.resolve({ ok: false, error: 'timeout', reply: null }))
  expect(await screen.findByRole('alert')).toHaveTextContent('ยังไม่ได้บันทึก')
  expect(screen.getByRole('group', { name: 'เวลาล้าง' })).toHaveTextContent('3 นาที')
  expect(save()).toBeEnabled()
})

test('missing or out-of-range cfg_pump shows warn note without save button enabled', async () => {
  const missingTb = createFakeTb({ snapshots: { d1: snapshot(null) } })
  const r1 = await open(missingTb)
  expect(screen.getByText(phrase(MISSING))).toBeInTheDocument()
  expect(save()).toBeDisabled()
  r1.unmount()

  const badTb = createFakeTb({ snapshots: { d1: snapshot({ ...PUMP_CFG, wash_on: 1 }) } })
  renderApp(badTb, '/settings/d1/wash', { layout: 'phone' })
  expect(await screen.findByText(phrase(OUT_OF_RANGE))).toBeInTheDocument()
})

test('offline disables save; dirty back opens unsaved guard', async () => {
  const r1 = await open(createFakeTb({ snapshots: { d1: snapshot(PUMP_CFG, { active: false }) } }))
  expect(screen.getByText(phrase('ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'))).toBeInTheDocument()
  expect(save()).toBeDisabled()
  r1.unmount()

  await open(createFakeTb({ snapshots: { d1: snapshot() } }))
  await click('เพิ่มเวลาล้าง')
  await click('กลับ')
  expect(await screen.findByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })).toBeInTheDocument()
})

test('wash timer screen has no axe violations across phone, narrow, and desk', async () => {
  for (const layout of ['phone', 'narrow', 'desk'] as const) {
    const { container, unmount } = renderApp(createFakeTb({ snapshots: { d1: snapshot() } }), '/settings/d1/wash', { layout })
    await screen.findByRole('group', { name: 'เวลาล้าง' })
    expect((await axe(container)).violations).toEqual([])
    unmount()
  }
})
