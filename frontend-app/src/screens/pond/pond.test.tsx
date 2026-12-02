import { act, screen, waitFor, within } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { setReducedMotion } from '@/test/setup'
import { lockedSnapshot, noDataSnapshot, offlineSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = Date.now()

function history() {
  // one point every 2 minutes for the last 24 hours (the board sends every 30 s)
  const points = Array.from({ length: 720 }, (_, i) => ({ ts: NOW - (719 - i) * 2 * 60_000, value: 26 + Math.sin(i / 60) / 2 }))
  return { d1: { pt100_temp_c: points } }
}

test('renders ข1 with live values and no stale tag', async () => {
  const { container } = renderApp(createFakeTb({ snapshots: { d1: okSnapshot(NOW) }, histories: history() }), '/pond/d1')
  expect(await screen.findByRole('heading', { name: 'ปลาปลอดภัย' })).toBeInTheDocument()
  expect(screen.getByText(phrase(/^ออนไลน์ · \d+ วินาทีที่แล้ว$/))).toBeInTheDocument()
  expect(screen.getByText(phrase('อัปเดตทุก 30 วินาที'))).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /^อุณหภูมิน้ำ 26.4 องศา อยู่ในช่วงปกติ/ })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /^ค่า pH 7.6 อยู่ในช่วงปกติ/ })).toBeInTheDocument()
  expect(screen.getByText('ไฟฟ้าตอนนี้')).toBeInTheDocument()
  expect([...container.querySelectorAll('.tile b')].map((b) => b.textContent)).toEqual(['ปั๊มน้ำ', 'ความเย็น', 'ล้างกรอง', 'กันปั๊มเดินแห้ง'])
  expect(screen.queryByText('ค่าเก่า')).toBeNull()
  expect(await screen.findByRole('img', { name: /กราฟอุณหภูมิน้ำ 24 ชั่วโมง/ })).toBeInTheDocument()
  await waitFor(() => expect(container.querySelector('[data-line]')).not.toBeNull())
  expect(container.querySelector('[data-gap]')).toBeNull()
})

test('renders ข2 with the alert card first and one pulsing button', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
  const { container } = renderApp(tb, '/pond/d1')
  const alert = await screen.findByRole('alert')
  expect(within(alert).getByRole('heading', { name: 'ต้องแก้ตอนนี้: ปั๊มน้ำถูกล็อก' })).toBeInTheDocument()
  expect(within(alert).getByText('ตรวจว่ามีน้ำในบ่อพัก และท่อหรือกรองไม่อุดตัน')).toBeInTheDocument()
  const main = container.querySelector('main')!
  expect(main.firstElementChild).toBe(alert)
  await waitFor(() => expect(within(alert).getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })).toHaveClass('pulse'))
  expect(container.querySelectorAll('.pulse')).toHaveLength(1)
  // no dry-run alarm to date it: the photo chip gives no time
  expect(screen.getByText(phrase('น้ำไม่หมุนเวียน'))).toBeInTheDocument()
  expect(screen.getByText('ปั๊มน้ำรอการแก้ไข')).toBeInTheDocument()
})

// bench 2026-12-02: the board resends dry_run_state every 30 s, so its timestamp is the last report,
// not the lock; the chip said "since 22:14" for a pump locked two days before
test('a locked pump is dated by its dry-run alarm, never by the last report of dry_run_state', async () => {
  const start = new Date(2026, 10, 30, 19, 28).getTime()
  const tb = createFakeTb({
    snapshots: { d1: lockedSnapshot(NOW) },
    alarms: { d1: [{ id: 'dr', type: 'rule_65001', severity: 'CRITICAL', acknowledged: false, startTs: start, name: 'ปั๊มน้ำเดินแห้ง', ruleId: 65001, deviceId: 'd1', signal: null, value: null, status: 'ACTIVE', clearTs: null }] },
  })
  renderApp(tb, '/pond/d1')
  await screen.findByRole('alert')
  expect(await screen.findByText(phrase(/^น้ำไม่หมุนเวียน ตั้งแต่ 19:28 น\.$/))).toBeInTheDocument()
  expect(screen.queryByText(phrase(/ตั้งแต่ \d\d:\d\d น\./), { selector: '.tile *' })).toBeNull()
})

test('a critical alarm that is not the dry-run lock shows its name and no unlock button', async () => {
  const tb = createFakeTb({
    snapshots: { d1: okSnapshot(NOW) },
    alarms: { d1: [{ id: 'a', type: 'rule_6', severity: 'CRITICAL', acknowledged: false, startTs: NOW - 60_000, name: 'ปั๊มน้ำไม่ทำงานตามคำสั่ง', ruleId: 6, deviceId: 'd1', signal: null, value: null, status: 'ACTIVE', clearTs: null }] },
  })
  renderApp(tb, '/pond/d1')
  const alert = await screen.findByRole('alert')
  expect(within(alert).getByRole('heading', { name: 'ต้องแก้ตอนนี้: ปั๊มน้ำไม่ทำงานตามคำสั่ง' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })).toBeNull()
})

test('renders ข3 with stale tags and disabled tiles', async () => {
  renderApp(createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } }), '/pond/d1')
  expect(await screen.findByRole('heading', { name: 'ติดต่อบ่อไม่ได้' })).toBeInTheDocument()
  expect(screen.getByText(phrase('ข้อมูลล่าสุดเมื่อ 14 นาทีที่แล้ว'))).toBeInTheDocument()
  expect(screen.getByText('บอร์ดยังทำงานตามที่ตั้งไว้')).toBeInTheDocument()
  expect(screen.getByText(phrase('ออฟไลน์ · 14 นาทีที่แล้ว'))).toBeInTheDocument()
  expect(screen.getAllByText('ค่าเก่า', { selector: '.tag' })).toHaveLength(2)
  expect(screen.getByText('สั่งงานไม่ได้ตอนนี้')).toBeInTheDocument()
  expect(screen.getByText('ไฟฟ้าล่าสุด')).toBeInTheDocument()
  expect(screen.queryAllByRole('button', { name: /ปั๊มน้ำ|ความเย็น|ล้างกรอง|กันปั๊มเดินแห้ง/ })).toHaveLength(0)
  expect(screen.queryByText(/แอปจะแจ้งเตือนอีกครั้ง/)).toBeNull()
})

test('renders a pond with no data', async () => {
  const { container } = renderApp(createFakeTb({ snapshots: { d1: noDataSnapshot(NOW) } }), '/pond/d1')
  expect(await screen.findByRole('heading', { name: 'ยังไม่มีข้อมูลจากบอร์ด' })).toBeInTheDocument()
  expect(screen.queryByText('ปลาปลอดภัย')).toBeNull()
  expect(screen.getAllByText('ยังไม่มีข้อมูล').length).toBeGreaterThanOrEqual(2)
  const text = container.textContent ?? ''
  expect(text).not.toContain('NaN')
  expect(text).not.toMatch(/(^|[^0-9.])0(\.0)?°/)
  expect(screen.queryAllByRole('button', { name: /ปั๊มน้ำ|ความเย็น|ล้างกรอง|กันปั๊มเดินแห้ง/ })).toHaveLength(0)
})

test('stale values while active keep tiles enabled', async () => {
  const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ ...okSnapshotParts() }, NOW - 120_000) } })
  renderApp(tb, '/pond/d1')
  expect(await screen.findAllByText('ค่าเก่า', { selector: '.tag' })).toHaveLength(2)
  expect(screen.getByText(phrase(/^ค่าเมื่อ \d\d:\d\d น\.$/))).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /^ความเย็น/ })).toBeEnabled()
})

function okSnapshotParts() {
  const s = okSnapshot(NOW)
  const plain = (b: Record<string, { value: unknown }>) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value]))
  return { telemetry: plain(s.telemetry), client: plain(s.client), server: plain(s.server) }
}

test('renders ข4 in the dark theme with no axe violations', async () => {
  const { container } = renderApp(createFakeTb({ snapshots: { d1: okSnapshot(NOW) } }), '/pond/d1', { theme: 'dark' })
  await screen.findByRole('heading', { name: 'ปลาปลอดภัย' })
  expect(container.querySelector('.ph[data-theme="dark"]')).not.toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('call button shows only when the shop phone is known', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) }, shop: { name: 'ร้านปลา', phone: '0812345678' } })
  renderApp(tb, '/pond/d1')
  expect(await screen.findByRole('link', { name: 'โทรหาช่าง' })).toHaveAttribute('href', 'tel:0812345678')
})

test('no call button without a shop phone', async () => {
  renderApp(createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } }), '/pond/d1')
  await screen.findByRole('alert')
  expect(screen.queryByRole('link', { name: 'โทรหาช่าง' })).toBeNull()
})

test('pond screens have no axe violations', async () => {
  const { container } = renderApp(createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } }), '/pond/d1')
  await screen.findByRole('alert')
  expect(await axe(container)).toHaveNoViolations()
})

test('numbers tick from the old value, not from 0', async () => {
  setReducedMotion(false)
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  const { container } = renderApp(tb, '/pond/d1')
  await screen.findByText('ไฟฟ้าตอนนี้')
  const big = () => container.querySelector('.big .tk')!
  await waitFor(() => expect(big().textContent).toBe('800'))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { pump_power_w: 200 } }, NOW)))
  const seen = big().textContent
  expect(Number(seen)).toBeGreaterThanOrEqual(800)
  expect(seen).not.toBe('0')
})

test('a power meter that does not answer says so where the watts would be', async () => {
  const s = okSnapshot(NOW, { pump_power_w: null, pump_meter_fault: true, chiller_meter_fault: false })
  renderApp(createFakeTb({ snapshots: { d1: s }, histories: history() }), '/pond/d1')
  expect(await screen.findByText('มิเตอร์ไม่ตอบ')).toBeInTheDocument()
  expect(screen.getAllByText('มิเตอร์ไม่ตอบ')).toHaveLength(1)
})

test('the pump card of an owner-stopped pump in a dry-run wait promises no retry and opens the pump page', async () => {
  const snap = okSnapshot(NOW, { relay1_on: false, pump_phase: 'IDLE', pump_is_running: false, pump_resume_sec: 0, dry_run_state: 'wait', dry_run_wait_sec: 600, dry_run_trips: 1 })
  const tb = createFakeTb({ snapshots: { d1: snap }, histories: history() })
  renderApp(tb, '/pond/d1')
  const card = await screen.findByRole('button', { name: /^ปั๊มน้ำ หยุดอยู่/ })
  expect(card).toHaveTextContent(/เปิดได้หลัง \d{2}:\d{2} น\./)
  expect(card).not.toHaveTextContent('จะลองเปิดเอง')
  expect(tb.rpcCalls).toHaveLength(0)
})
