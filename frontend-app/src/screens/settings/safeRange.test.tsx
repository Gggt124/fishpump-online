import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { RpcResult } from '@/tb/client'
import { createFakeTb, makeSnapshot, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { noDataSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = Date.now()

const PH = { id: 1, name: 'pH ผิดช่วง', enabled: false, signal: 'water_ph', condition: 'outside', lo: 6.5, hi: 8.5, hysteresis: 0.1, delay_sec: 60, severity: 'warning', latch: false }
const HOT = { id: 2, name: 'น้ำร้อนเกิน', enabled: false, signal: 'pt100_temp_c', condition: 'above', threshold: 32, hysteresis: 0.5, delay_sec: 60, severity: 'warning', latch: false }
const TEMP = { id: 30, name: 'น้ำผิดช่วงของช่าง', enabled: true, signal: 'pt100_temp_c', condition: 'outside', lo: 25, hi: 29, hysteresis: 0.5, delay_sec: 120, severity: 'critical', latch: true, gate: { signal: 'relay1_on', when: true } }
const FACTORY = [PH, HOT]
const SET = [{ ...PH, enabled: true, lo: 7.0, hi: 8.2 }, TEMP]

function snapshot(rules: unknown[] | null = SET, opts: { active?: boolean } = {}) {
  const base = okSnapshot(NOW)
  const extra = makeSnapshot({ client: rules ? { alarm_rules: rules } : {} }, NOW - 3000)
  return {
    telemetry: base.telemetry,
    client: { ...base.client, alarm_rules: extra.client.alarm_rules },
    server: { active: { ts: NOW, value: opts.active ?? true } },
  }
}

async function open(tb: FakeTb, layout: 'phone' | 'narrow' | 'desk' = 'phone') {
  renderApp(tb, '/settings/d1/safe', { layout })
  await screen.findByRole('heading', { level: 1, name: 'ช่วงปกติของน้ำ' })
  await waitFor(() => expect(document.querySelector('.skel')).toBeNull())
}

const card = (name: string) => screen.getByRole('region', { name })
const save = () => screen.getByRole('button', { name: /^(บันทึกลงบอร์ด|กำลังส่งไปที่บอร์ด)/ })
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const bytes = (o: unknown) => new TextEncoder().encode(JSON.stringify(o)).length

test('the screen shows both ranges, the alert switch and the locked guard row', async () => {
  await open(createFakeTb({ snapshots: { d1: snapshot() } }))
  expect(screen.getByRole('button', { name: 'กลับ' })).toBeInTheDocument()
  expect(screen.getByText(phrase('แอปจะแจ้งเตือนเมื่อน้ำออกนอกช่วงนี้นานเกิน 5 นาที และแถบเขียวในกราฟใช้ช่วงนี้'))).toBeInTheDocument()
  expect(within(card('อุณหภูมิน้ำ')).getByRole('group', { name: 'อุณหภูมิต่ำสุด' })).toHaveTextContent('25.0 °C')
  expect(within(card('อุณหภูมิน้ำ')).getByRole('group', { name: 'อุณหภูมิสูงสุด' })).toHaveTextContent('29.0 °C')
  expect(within(card('ค่า pH')).getByRole('group', { name: 'ค่า pH ต่ำสุด' })).toHaveTextContent('7.0')
  expect(within(card('ค่า pH')).getByRole('group', { name: 'ค่า pH สูงสุด' })).toHaveTextContent('8.2')
  expect(screen.getByRole('button', { name: 'ใช้ค่าเริ่มต้น (24–28° · pH 7.0–8.2)' })).toBeInTheDocument()
  expect(screen.getByRole('switch', { name: 'ค่าออกนอกช่วงปลอดภัย' })).toBeChecked()
  expect(screen.getByText(phrase('ต้องนานเกิน 5 นาที กันเตือนพร่ำเพรื่อ'))).toBeInTheDocument()
  expect(screen.getByText(phrase('ปั๊มถูกตัดหรือถูกล็อก'))).toBeInTheDocument()
  expect(screen.getByText(phrase('เปิดไว้เสมอ เพื่อความปลอดภัยของปลา'))).toBeInTheDocument()
  expect(screen.getByText('เปิดตลอด')).toBeInTheDocument()
  expect(screen.queryByText(/ติดต่อบ่อไม่ได้นานเกิน/)).toBeNull()
  expect(save()).toBeDisabled()
})

test('a factory board shows the pH rule, the default temperature and the alert off', async () => {
  await open(createFakeTb({ snapshots: { d1: snapshot(FACTORY) } }))
  expect(screen.getByRole('group', { name: 'อุณหภูมิต่ำสุด' })).toHaveTextContent('24.0 °C')
  expect(screen.getByRole('group', { name: 'ค่า pH ต่ำสุด' })).toHaveTextContent('6.5')
  expect(screen.getByRole('switch', { name: 'ค่าออกนอกช่วงปลอดภัย' })).not.toBeChecked()
})

test('steppers stop at the limits and at the gap', async () => {
  await open(createFakeTb({ snapshots: { d1: snapshot([{ ...PH, lo: 7, hi: 7.2 }, { ...TEMP, lo: 15, hi: 16 }]) } }))
  expect(screen.getByRole('button', { name: 'เพิ่มค่า pH ต่ำสุด' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'ลดค่า pH สูงสุด' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'ลดอุณหภูมิต่ำสุด' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'เพิ่มอุณหภูมิสูงสุด' })).toBeEnabled()
})

test('the default button sets both ranges to the defaults without saving', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  await open(tb)
  await click('ใช้ค่าเริ่มต้น (24–28° · pH 7.0–8.2)')
  expect(screen.getByRole('group', { name: 'อุณหภูมิต่ำสุด' })).toHaveTextContent('24.0 °C')
  expect(screen.getByRole('group', { name: 'อุณหภูมิสูงสุด' })).toHaveTextContent('28.0 °C')
  expect(save()).toBeEnabled()
  expect(tb.rpcCalls).toEqual([])
})

test('save sends the temperature rule, then the pH rule, whole and each under the board limit', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  await open(tb)
  await click('ลดอุณหภูมิต่ำสุด')
  await click('เพิ่มค่า pH สูงสุด')
  await userEvent.click(save())
  expect(await screen.findByText(phrase('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว'))).toBeInTheDocument()
  expect(tb.rpcCalls.map((c) => c.method)).toEqual(['alarms.rules.set', 'alarms.rules.set'])
  expect(tb.rpcCalls[0].params).toEqual({ ...TEMP, lo: 24.5, hi: 29, enabled: true })
  expect(tb.rpcCalls[1].params).toEqual({ ...SET[0], lo: 7, hi: 8.3, enabled: true })
  for (const c of tb.rpcCalls) expect(bytes(c.params)).toBeLessThanOrEqual(767)
  expect(save()).toBeDisabled()
})

test('only the changed range is sent', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  await open(tb)
  await click('เพิ่มค่า pH สูงสุด')
  await userEvent.click(save())
  await screen.findByText(phrase('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว'))
  expect(tb.rpcCalls.map((c) => (c.params as { id: number }).id)).toEqual([1])
})

test('a missing temperature rule is created and the sent rule fits 767 bytes', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot(FACTORY) } })
  await open(tb)
  await click('เพิ่มอุณหภูมิต่ำสุด')
  await userEvent.click(save())
  await screen.findByText(phrase('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว'))
  const [call] = tb.rpcCalls
  expect(call.params).toEqual({
    name: 'อุณหภูมิน้ำผิดช่วง', signal: 'pt100_temp_c', condition: 'outside', lo: 24.5, hi: 28,
    severity: 'warning', hysteresis: 0.3, delay_sec: 300, latch: false, enabled: false,
  })
  expect(bytes(call.params)).toBeLessThanOrEqual(767)
})

test('the alert switch alone sends both rules with the new enabled', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  await open(tb)
  await userEvent.click(screen.getByRole('switch', { name: 'ค่าออกนอกช่วงปลอดภัย' }))
  await userEvent.click(save())
  await screen.findByText(phrase('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว'))
  expect(tb.rpcCalls.map((c) => (c.params as { id: number }).id)).toEqual([30, 1])
  expect(tb.rpcCalls.map((c) => (c.params as { enabled: boolean }).enabled)).toEqual([false, false])
})

test('the first rule failing does not send the second and says why', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  tb.onRpc('alarms.rules.set', { ok: false, error: 'rules_full', reply: null })
  await open(tb)
  await userEvent.click(screen.getByRole('switch', { name: 'ค่าออกนอกช่วงปลอดภัย' }))
  await userEvent.click(save())
  const note = await screen.findByRole('alert')
  expect(note).toHaveTextContent('ยังไม่ได้บันทึก')
  expect(note).toHaveTextContent('บอร์ดเก็บกฎแจ้งเตือนได้เต็มแล้ว แจ้งร้านให้ลบกฎที่ไม่ใช้')
  expect(tb.rpcCalls).toHaveLength(1)
  expect(save()).toBeEnabled()
})

test('second rule failing says the first was saved', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  tb.onRpc('alarms.rules.set', (p) => ((p as { id?: number }).id === 30 ? { ok: true, reply: { ok: true, rule: p } } : { ok: false, error: 'storage_failed', reply: null }))
  await open(tb)
  await userEvent.click(screen.getByRole('switch', { name: 'ค่าออกนอกช่วงปลอดภัย' }))
  await userEvent.click(save())
  const note = await screen.findByRole('alert')
  expect(note).toHaveTextContent('บันทึกอุณหภูมิแล้ว แต่ยังไม่ได้บันทึก pH บอร์ดบันทึกค่าไม่สำเร็จ ลองใหม่อีกครั้ง')
  expect(screen.queryByText('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว')).toBeNull()
  expect(tb.rpcCalls).toHaveLength(2)
  // trying again sends only the pH rule: the temperature rule is already stored
  await userEvent.click(save())
  await screen.findByRole('alert')
  expect(tb.rpcCalls.map((c) => (c.params as { id: number }).id)).toEqual([30, 1, 1])
})

test('a temperature rule created by the first save is not created again by the retry', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot(FACTORY) } })
  let n = 0
  tb.onRpc('alarms.rules.set', (p) => {
    n += 1
    if (n === 1) return { ok: true, reply: { ok: true, rule: { ...(p as object), id: 40 } } }
    return n === 2 ? { ok: false, error: 'unavailable', reply: null } : { ok: true, reply: { ok: true, rule: p } }
  })
  await open(tb)
  await userEvent.click(screen.getByRole('switch', { name: 'ค่าออกนอกช่วงปลอดภัย' }))
  await userEvent.click(save())
  await screen.findByRole('alert')
  await userEvent.click(save())
  await screen.findByText(phrase('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว'))
  expect(tb.rpcCalls).toHaveLength(3)
  expect(tb.rpcCalls[0].params).not.toHaveProperty('id')
  expect(tb.rpcCalls[2].params).toMatchObject({ id: 1 })
})

test('after a partial save a fresh alarm_rules attribute still lets the pH rule be saved', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot(FACTORY) } })
  tb.onRpc('alarms.rules.set', (p) =>
    (p as { id?: number }).id === undefined ? { ok: true, reply: { ok: true, rule: { ...(p as object), id: 40 } } } : { ok: false, error: 'storage_failed', reply: null })
  await open(tb)
  await userEvent.click(screen.getByRole('switch', { name: 'ค่าออกนอกช่วงปลอดภัย' }))
  await userEvent.click(save())
  expect(await screen.findByRole('alert')).toHaveTextContent('บันทึกอุณหภูมิแล้ว แต่ยังไม่ได้บันทึก pH')
  const created = (tb.rpcCalls[0].params as object)
  act(() => {
    tb.push('d1', makeSnapshot({ client: { alarm_rules: [PH, HOT, { ...created, id: 40 }] } }, NOW))
  })
  await waitFor(() => expect(save()).toBeEnabled())
  tb.onRpc('alarms.rules.set', { ok: true, reply: { ok: true } })
  await userEvent.click(save())
  await screen.findByText(phrase('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว'))
  expect(tb.rpcCalls).toHaveLength(3)
  expect(tb.rpcCalls[2].params).toMatchObject({ id: 1, enabled: true })
})

test('turning the alert off with only a pH rule sends the pH rule and creates no temperature rule', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot([{ ...PH, enabled: true }]) } })
  await open(tb)
  await userEvent.click(screen.getByRole('switch', { name: 'ค่าออกนอกช่วงปลอดภัย' }))
  await userEvent.click(save())
  await screen.findByText(phrase('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว'))
  expect(tb.rpcCalls).toHaveLength(1)
  expect(tb.rpcCalls[0].params).toMatchObject({ id: 1, enabled: false })
})

test('double tap on save sends one rpc and the button says it is saving', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  let resolve: (r: RpcResult) => void = () => {}
  tb.onRpc('alarms.rules.set', () => new Promise<RpcResult>((r) => (resolve = r)))
  await open(tb)
  await click('เพิ่มอุณหภูมิสูงสุด')
  await userEvent.dblClick(save())
  expect(tb.rpcCalls).toHaveLength(1)
  expect(screen.getByRole('button', { name: /กำลังส่งไปที่บอร์ด/ })).toHaveAttribute('aria-disabled', 'true')
  await act(async () => resolve({ ok: true, reply: { ok: true } }))
  expect(tb.rpcCalls).toHaveLength(1)
})

test('no alarm_rules means no save', async () => {
  const tb = createFakeTb({ snapshots: { d1: noDataSnapshot(NOW) } })
  await open(tb)
  expect(await screen.findByText(phrase('ยังไม่ได้ค่าจากบอร์ด'))).toBeInTheDocument()
  expect(screen.queryByRole('spinbutton')).toBeNull()
  expect(save()).toBeDisabled()
  expect(tb.rpcCalls).toEqual([])
})

test('save is disabled while the pond is offline', async () => {
  const tb = createFakeTb({ snapshots: { d1: snapshot(SET, { active: false }) } })
  await open(tb)
  await click('เพิ่มอุณหภูมิสูงสุด')
  expect(screen.getByText(phrase('ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'))).toBeInTheDocument()
  expect(save()).toBeDisabled()
  expect(tb.rpcCalls).toEqual([])
})

test('dirty back asks unsaved guard, archived family role can edit as customer, and ?from=/start returns to /start?step=3 after save', async () => {
  const tbFamily = createFakeTb({ snapshots: { d1: snapshot() } })
  tbFamily.user = { ...tbFamily.user!, fishpumpRole: 'family' }
  const f = renderApp(tbFamily, '/settings/d1/safe', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeInTheDocument()
  expect(screen.queryByText(/ลูกค้าดูช่วงปกติได้อย่างเดียว/)).toBeNull()
  f.unmount()

  const tb = createFakeTb({ snapshots: { d1: snapshot() } })
  const onb = renderApp(tb, '/settings/d1/safe?from=/start', { layout: 'phone' })
  await screen.findByText('อุณหภูมิน้ำ')
  await click('เพิ่มอุณหภูมิสูงสุด')
  await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
  expect(await screen.findByRole('dialog')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'แก้ต่อ' }))
  await userEvent.click(save())
  await waitFor(() => expect(onb.router.state.location.pathname + onb.router.state.location.search).toBe('/start?step=3'))
  onb.unmount()
})

test('safe range screen has no axe violations across phone, narrow, and desk', async () => {
  for (const layout of ['phone', 'narrow', 'desk'] as const) {
    const { container, unmount } = renderApp(createFakeTb({ snapshots: { d1: snapshot() } }), '/settings/d1/safe', { layout })
    await screen.findByText('อุณหภูมิน้ำ')
    await waitFor(async () => expect(await axe(container)).toHaveNoViolations())
    unmount()
  }
})
