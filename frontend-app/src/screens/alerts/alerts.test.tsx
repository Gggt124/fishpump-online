import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { clockText } from '@/domain/format'
import type { TbAlarm } from '@/tb/client'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { lockedSnapshot, offlineSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = new Date(2026, 10, 30, 15, 12, 0).getTime()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
})

function alarm(over: Partial<TbAlarm> = {}): TbAlarm {
  return {
    id: 'warm', type: 'rule_2', severity: 'MAJOR', acknowledged: false, startTs: NOW - 30 * 60_000, name: 'น้ำอุ่นกว่าปกติ',
    ruleId: 2, deviceId: 'd1', signal: 'pt100_temp_c', value: 29.3, status: 'ACTIVE', clearTs: null, ...over,
  }
}
const LOCK = alarm({ id: 'lock', type: 'rule_65001', severity: 'CRITICAL', name: null, ruleId: 65001, signal: null, value: null, startTs: NOW - 38 * 60_000 })

function pondTb(alarms: TbAlarm[], shopPhone: string | null = null) {
  return createFakeTb({
    snapshots: { d1: okSnapshot(NOW) },
    alarms: { d1: alarms },
    shop: { name: 'ร้านปลา', phone: shopPhone },
  })
}

test('alerts list shows bad first, then warnings, with the right buttons', async () => {
  const tb = pondTb([alarm(), LOCK])
  renderApp(tb, '/alerts')
  const cards = await screen.findAllByRole('region', { name: /ปั๊มน้ำถูกล็อก|น้ำอุ่นกว่าปกติ/ })
  expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual(['ปั๊มน้ำถูกล็อก', 'น้ำอุ่นกว่าปกติ'])
  expect(screen.getByText('2 เรื่อง')).toBeInTheDocument()
  expect(within(cards[0]).getByRole('link', { name: 'ดูวิธีแก้' })).toHaveAttribute('href', '/alerts/lock')
  expect(within(cards[0]).queryByRole('button', { name: 'รับทราบ' })).toBeNull()
  expect(within(cards[1]).getByRole('button', { name: 'รับทราบ' })).toBeEnabled()
  expect(within(cards[1]).getByRole('link', { name: 'ดูกราฟ' })).toHaveAttribute('href', '/graph')
  expect(within(cards[1]).getByText(phrase(`บ่อหน้าบ้าน · 29.3° · ตั้งแต่ ${clockText(NOW - 30 * 60_000)}`))).toBeInTheDocument()
})

test('an acknowledged warning shows the tag instead of the button', async () => {
  renderApp(pondTb([alarm({ acknowledged: true })]), '/alerts')
  const card = await screen.findByRole('region', { name: 'น้ำอุ่นกว่าปกติ' })
  expect(within(card).getByText('รับทราบแล้ว')).toBeInTheDocument()
  expect(within(card).queryByRole('button', { name: 'รับทราบ' })).toBeNull()
})

test('ack sends to the board, then ThingsBoard, and the card becomes acknowledged', async () => {
  const tb = pondTb([alarm()])
  const real = tb.ackAlarm
  tb.ackAlarm = async (id) => {
    await real(id)
    tb.alarms.d1 = [alarm({ acknowledged: true })]
  }
  renderApp(tb, '/alerts')
  await userEvent.click(await screen.findByRole('button', { name: 'รับทราบ' }))
  await waitFor(() => expect(tb.acked).toEqual(['warm']))
  expect(tb.rpcCalls.filter((c) => c.method === 'alarms.ack')).toEqual([{ deviceId: 'd1', method: 'alarms.ack', params: { id: 2 } }])
  expect(await screen.findByText('รับทราบแล้ว')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'แจ้งเตือน' })).toBeInTheDocument()
})

test('the ack button says it is sending until the board answers', async () => {
  const tb = pondTb([alarm()])
  let answer!: (r: { ok: true; reply: { ok: true } }) => void
  tb.onRpc('alarms.ack', () => new Promise((res) => { answer = res }))
  renderApp(tb, '/alerts')
  await userEvent.click(await screen.findByRole('button', { name: 'รับทราบ' }))
  const busy = await screen.findByRole('button', { name: 'กำลังส่ง…' })
  expect(busy).toBeDisabled()
  answer({ ok: true, reply: { ok: true } })
  await waitFor(() => expect(tb.acked).toEqual(['warm']))
})

test('board not_found still acks on ThingsBoard and shows no error', async () => {
  const tb = pondTb([alarm()])
  tb.onRpc('alarms.ack', { ok: false, error: 'not_found', reply: { ok: false, error: 'not_found' } })
  renderApp(tb, '/alerts')
  await userEvent.click(await screen.findByRole('button', { name: 'รับทราบ' }))
  await waitFor(() => expect(tb.acked).toEqual(['warm']))
  expect(screen.queryByText(/ไม่พบเรื่องนี้ในบอร์ด/)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('a board error shows its reason under the card and ThingsBoard is not touched', async () => {
  const tb = pondTb([alarm()])
  tb.onRpc('alarms.ack', { ok: false, error: 'unavailable', reply: null })
  renderApp(tb, '/alerts')
  await userEvent.click(await screen.findByRole('button', { name: 'รับทราบ' }))
  expect(await screen.findByText('บอร์ดยังไม่พร้อม ลองใหม่อีกครั้งในอีกสักครู่')).toBeInTheDocument()
  expect(tb.acked).toEqual([])
  expect(screen.getByRole('button', { name: 'รับทราบ' })).toBeEnabled()
})

test('ack button is disabled while the pond is offline', async () => {
  const tb = pondTb([alarm()])
  tb.snapshots.d1 = offlineSnapshot(NOW)
  renderApp(tb, '/alerts')
  const button = await screen.findByRole('button', { name: 'รับทราบ' })
  await waitFor(() => expect(button).toBeDisabled())
  expect(screen.getByText('ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้')).toBeInTheDocument()
})

test('the history lists what cleared, newest first', async () => {
  const tb = pondTb([alarm()])
  tb.clearedAlarmList.d1 = [
    alarm({ id: 'c1', status: 'CLEARED', name: 'ค่า pH ต่ำกว่าปกติ', signal: 'water_ph', value: 6.8, startTs: NOW - 5 * 86_400_000, clearTs: NOW - 5 * 86_400_000 + 7_200_000 }),
    alarm({ id: 'c2', status: 'CLEARED', name: 'ติดต่อบ่อไม่ได้', signal: null, value: null, startTs: NOW - 3_600_000, clearTs: NOW - 1_800_000 }),
  ]
  renderApp(tb, '/alerts')
  expect(await screen.findByRole('heading', { name: 'ก่อนหน้า' })).toBeInTheDocument()
  await waitFor(() => expect(document.querySelectorAll('.list .row')).toHaveLength(2))
  const rows = document.querySelectorAll('.list .row')
  expect([...rows].map((r) => r.querySelector('b')?.textContent)).toEqual(['ติดต่อบ่อไม่ได้', 'ค่า pH ต่ำกว่าปกติ pH 6.8'])
  expect(rows[0]).toHaveTextContent('วันนี้')
  expect(rows[1]).toHaveTextContent('25 พ.ย.')
})

test('a failed load says so and offers to try again', async () => {
  const tb = pondTb([])
  tb.activeAlarms = async () => { throw new Error('down') }
  renderApp(tb, '/alerts')
  expect(await screen.findByRole('heading', { name: 'โหลดแจ้งเตือนไม่สำเร็จ' })).toBeInTheDocument()
})

test('detail of the dry-run alarm offers unlock and leads to the working screen', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) }, alarms: { d1: [LOCK] }, shop: { name: 'ร้านปลา', phone: '081-234-5678' } })
  renderApp(tb, '/alerts/lock')
  const hero = await screen.findByRole('alert')
  expect(within(hero).getByRole('heading', { name: 'ยังไม่แก้' })).toBeInTheDocument()
  expect(within(hero).getByText(phrase(`บ่อหน้าบ้าน · ตั้งแต่ ${clockText(NOW - 38 * 60_000)} (38 นาทีที่แล้ว)`))).toBeInTheDocument()
  expect(screen.getByText(phrase(/^ระบบไม่เห็นน้ำไหลผ่านปั๊ม/))).toBeInTheDocument()
  expect(screen.getByText(phrase('ตรวจว่ามีน้ำในบ่อพัก และท่อหรือกรองไม่อุดตัน'))).toBeInTheDocument()
  expect(screen.getByText(phrase(/^ถ้าปลดล็อกแล้วน้ำยังไม่ไหล/))).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'โทรหาช่าง' })).toHaveAttribute('href', 'tel:0812345678')
  await userEvent.click(screen.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }))
  await waitFor(() => expect(tb.rpcCalls.map((c) => c.method)).toContain('pump.start'))
  expect(await screen.findByRole('heading', { name: 'กำลังปลดล็อกปั๊มน้ำ' })).toBeInTheDocument()
})

test('detail of another alarm shows what the board saw and the ways on', async () => {
  const tb = pondTb([alarm()], '0812345678')
  renderApp(tb, '/alerts/warm')
  expect(await screen.findByText(phrase(`น้ำอุ่นกว่าปกติ ค่าที่บอร์ดเห็น 29.3° ตั้งแต่ ${clockText(NOW - 30 * 60_000)}`))).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('link', { name: 'ดูกราฟ' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'ดูหน้าบ่อ' })).toHaveAttribute('href', '/pond/d1')
  expect(await screen.findByRole('link', { name: 'โทรหาช่าง' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'รับทราบ' }))
  await waitFor(() => expect(tb.acked).toEqual(['warm']))
})

test('detail of an alarm that has cleared says so and goes back', async () => {
  const tb = pondTb([])
  tb.clearedAlarmList.d1 = [alarm({ id: 'gone', status: 'CLEARED', startTs: NOW - 3_600_000, clearTs: NOW - 1_800_000 })]
  renderApp(tb, '/alerts/gone')
  expect(await screen.findByRole('heading', { name: 'เรื่องนี้กลับมาปกติแล้ว' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'กลับไปแจ้งเตือน' }))
  expect(await screen.findByRole('heading', { name: 'ไม่มีเรื่องค้าง' })).toBeInTheDocument()
})

test('detail of an id the app does not know does not claim it is back to normal', async () => {
  renderApp(pondTb([]), '/alerts/nope')
  expect(await screen.findByRole('heading', { name: 'ไม่พบเรื่องนี้ในรายการที่ยังค้าง' })).toBeInTheDocument()
  expect(screen.queryByText('เรื่องนี้กลับมาปกติแล้ว')).toBeNull()
  // nothing is known about it, so the screen does not wear the green "fine" look either
  expect(document.querySelector('main .bg-ok')).toBeNull()
  expect(screen.getByRole('link', { name: 'กลับไปแจ้งเตือน' })).toBeInTheDocument()
})

test('no active alarms shows the empty screen and the history on demand', async () => {
  const tb = pondTb([])
  tb.clearedAlarmList.d1 = [alarm({ id: 'c1', status: 'CLEARED', startTs: NOW - 3_600_000, clearTs: NOW - 1_800_000 })]
  renderApp(tb, '/alerts')
  expect(await screen.findByRole('heading', { name: 'ไม่มีเรื่องค้าง' })).toBeInTheDocument()
  expect(screen.getByText(phrase('ทุกบ่อปกติดี ถ้ามีเรื่องที่ต้องดู จะขึ้นที่นี่และที่หน้าบ่อ'))).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'ก่อนหน้า' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'ดูประวัติ 30 วัน' }))
  expect(await screen.findByRole('heading', { name: 'ก่อนหน้า' })).toBeInTheDocument()
  await waitFor(() => expect(document.querySelectorAll('.list .row')).toHaveLength(1))
})

function twoPonds(second: ReturnType<typeof okSnapshot> | null) {
  const tb = createFakeTb({
    snapshots: { d1: okSnapshot(NOW), ...(second ? { d2: second } : {}) },
    alarms: { d1: [], d2: [] },
    ponds: [
      { id: 'd1', name: 'pond-1', label: 'บ่อหน้าบ้าน' },
      { id: 'd2', name: 'pond-2', label: 'บ่อหลังบ้าน' },
    ],
  })
  return tb
}

test('with no alarms but a pond that cannot be reached, the tab does not say every pond is fine', async () => {
  renderApp(twoPonds(offlineSnapshot(NOW)), '/alerts')
  expect(await screen.findByRole('heading', { name: 'ไม่มีเรื่องค้าง แต่ยังไม่รู้สถานะบางบ่อ' })).toBeInTheDocument()
  expect(screen.getByText(phrase('ติดต่อ บ่อหลังบ้าน ไม่ได้'))).toBeInTheDocument()
  expect(screen.queryByText(/ทุกบ่อปกติดี/)).toBeNull()
  expect(document.querySelector('.empty .circ')).not.toHaveClass('bg-ok')
})

test('with no alarms but a stale pond, the tab says the values are old', async () => {
  const stale = makeSnapshot({ telemetry: { pt100_temp_c: 26, water_ph: 7.6 }, server: { active: true } }, NOW - 10 * 60_000)
  renderApp(twoPonds(stale), '/alerts')
  expect(await screen.findByRole('heading', { name: 'ไม่มีเรื่องค้าง แต่ยังไม่รู้สถานะบางบ่อ' })).toBeInTheDocument()
  expect(screen.getByText(phrase('บ่อหลังบ้าน ค่าเก่า ยังไม่รู้สถานะตอนนี้'))).toBeInTheDocument()
  expect(screen.queryByText(/ทุกบ่อปกติดี/)).toBeNull()
})

test('with no alarms and a pond whose status could not be read, the tab does not say every pond is fine', async () => {
  const tb = twoPonds(okSnapshot(NOW))
  const snap = tb.snapshot
  tb.snapshot = (id) => (id === 'd2' ? Promise.reject(new Error('down')) : snap(id))
  renderApp(tb, '/alerts')
  expect(await screen.findByRole('heading', { name: 'ไม่มีเรื่องค้าง แต่ยังไม่รู้สถานะบางบ่อ' })).toBeInTheDocument()
  expect(screen.getByText(phrase('บ่อหลังบ้าน ค่าเก่า ยังไม่รู้สถานะตอนนี้'))).toBeInTheDocument()
  expect(screen.queryByText(/ทุกบ่อปกติดี/)).toBeNull()
})

test('with no alarms and every pond online and fresh, the tab says every pond is fine', async () => {
  renderApp(twoPonds(okSnapshot(NOW)), '/alerts')
  expect(await screen.findByRole('heading', { name: 'ไม่มีเรื่องค้าง' })).toBeInTheDocument()
  expect(screen.getByText(phrase('ทุกบ่อปกติดี ถ้ามีเรื่องที่ต้องดู จะขึ้นที่นี่และที่หน้าบ่อ'))).toBeInTheDocument()
  expect(document.querySelector('.empty .circ')).toHaveClass('bg-ok')
})

test("an alert's graph link opens the graph of the alert's own pond, not the pond in danger", async () => {
  const tb = createFakeTb({
    snapshots: { d1: okSnapshot(NOW), d2: lockedSnapshot(NOW) },
    alarms: { d1: [alarm()], d2: [] },
    ponds: [
      { id: 'd1', name: 'pond-1', label: 'บ่อหน้าบ้าน' },
      { id: 'd2', name: 'pond-2', label: 'บ่อหลังบ้าน' },
    ],
  })
  renderApp(tb, '/alerts')
  const card = await screen.findByRole('region', { name: 'น้ำอุ่นกว่าปกติ' })
  await userEvent.click(within(card).getByRole('link', { name: 'ดูกราฟ' }))
  expect(await screen.findByRole('button', { name: /บ่อหน้าบ้าน มี 2 บ่อ/ })).toBeInTheDocument()
})

test('the alerts tab badge counts unacknowledged alarms of every pond', async () => {
  const tb = createFakeTb({
    ponds: [{ id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' }, { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' }],
    snapshots: { d1: okSnapshot(NOW), d2: okSnapshot(NOW) },
    alarms: { d1: [alarm({ id: 'a' }), alarm({ id: 'b', acknowledged: true })], d2: [alarm({ id: 'c', deviceId: 'd2' })] },
  })
  renderApp(tb, '/graph')
  expect(await screen.findByRole('link', { name: 'แจ้งเตือน 2 เรื่องที่ยังไม่รับทราบ' })).toBeInTheDocument()
})

test('the bell on the pond page counts the alerts of every pond and its box opens the alerts', async () => {
  const tb = createFakeTb({
    ponds: [{ id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' }, { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' }],
    snapshots: { d1: okSnapshot(NOW), d2: okSnapshot(NOW) },
    alarms: { d1: [alarm({ id: 'a' }), alarm({ id: 'b', acknowledged: true })], d2: [alarm({ id: 'c', deviceId: 'd2' })] },
  })
  const { router } = renderApp(tb, '/pond/d1')
  await userEvent.click(await screen.findByRole('button', { name: 'แจ้งเตือน 2 เรื่องใหม่' }))
  await userEvent.click(await screen.findByRole('link', { name: /^ดูทั้งหมด/ }))
  expect(router.state.location.pathname).toBe('/alerts')
})

test('alert screens have no axe violations', async () => {
  const tb = pondTb([alarm(), LOCK])
  tb.clearedAlarmList.d1 = [alarm({ id: 'c1', status: 'CLEARED', startTs: NOW - 3_600_000, clearTs: NOW - 1_800_000 })]
  const list = renderApp(tb, '/alerts')
  await screen.findByRole('button', { name: 'รับทราบ' })
  expect(await axe(list.container)).toHaveNoViolations()
  list.unmount()
  const detail = renderApp(tb, '/alerts/warm')
  await screen.findByRole('link', { name: 'ดูหน้าบ่อ' })
  expect(await axe(detail.container)).toHaveNoViolations()
  detail.unmount()
  const empty = renderApp(pondTb([]), '/alerts')
  await screen.findByRole('heading', { name: 'ไม่มีเรื่องค้าง' })
  expect(await axe(empty.container)).toHaveNoViolations()
})

const UNLOCK = 'ปลดล็อกและเปิดปั๊ม'

function lockTb(telemetry: Record<string, unknown> = {}, server: Record<string, unknown> = { active: true }) {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) }, alarms: { d1: [LOCK] } })
  tb.snapshots.d1 = makeSnapshot({ telemetry: { ...Object.fromEntries(Object.entries(lockedSnapshot(NOW).telemetry).map(([k, v]) => [k, v.value])), ...telemetry }, server }, NOW - 4000)
  return tb
}

test('detail: while the board waits to retry there is no unlock, the hint says so, and nothing is sent', async () => {
  const tb = lockTb({ dry_run_state: 'wait' })
  renderApp(tb, '/alerts/lock')
  expect(await screen.findByText('ปั๊มกำลังรอลองใหม่เอง รอให้ครบเวลาก่อน')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: UNLOCK })).toBeNull()
  expect(screen.getByRole('link', { name: 'ดูหน้าบ่อ' })).toHaveAttribute('href', '/pond/d1')
  expect(tb.rpcCalls).toEqual([])
})

test('detail: an offline pond shows the unlock disabled with the offline line and sends nothing', async () => {
  const tb = lockTb({}, { active: false })
  renderApp(tb, '/alerts/lock')
  expect(await screen.findByText('ติดต่อบ่อไม่ได้ตอนนี้ สั่งไม่ได้')).toBeInTheDocument()
  expect(screen.queryByText(/บันทึกไม่ได้/)).toBeNull()
  const button = screen.getByRole('button', { name: UNLOCK })
  expect(button).toBeDisabled()
  await userEvent.click(button)
  expect(tb.rpcCalls).toEqual([])
})

test('detail: before the pond values arrive the unlock is disabled and sends nothing', async () => {
  const tb = lockTb()
  let calls = 0
  const snap = tb.snapshot
  tb.snapshot = (id) => (++calls === 1 ? snap(id) : new Promise(() => {}))
  tb.subscribe = () => () => {}
  renderApp(tb, '/alerts/lock')
  const button = await screen.findByRole('button', { name: UNLOCK })
  expect(button).toBeDisabled()
  await userEvent.click(button)
  expect(tb.rpcCalls).toEqual([])
})

test('detail: once the lock has cleared a stale alarm offers no unlock, only the pond page', async () => {
  const tb = lockTb({ dry_run_state: 'monitor' })
  renderApp(tb, '/alerts/lock')
  expect(await screen.findByRole('link', { name: 'ดูหน้าบ่อ' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: UNLOCK })).toBeNull()
  expect(tb.rpcCalls).toEqual([])
})

test('a history that fails to load says so with a retry, and is not shown as empty', async () => {
  const tb = pondTb([alarm()])
  tb.clearedAlarms = async () => { throw new Error('down') }
  renderApp(tb, '/alerts')
  expect(await screen.findByText('โหลดประวัติไม่สำเร็จ')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
  expect(screen.queryByText('ไม่มีเรื่องใน 30 วันล่าสุด')).toBeNull()
})
