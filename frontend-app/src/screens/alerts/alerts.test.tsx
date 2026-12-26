import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { clockText } from '@/domain/format'
import type { TbAlarm } from '@/tb/client'
import { createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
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
    id: 'warm',
    type: 'rule_2',
    severity: 'MAJOR',
    acknowledged: false,
    startTs: NOW - 30 * 60_000,
    name: 'น้ำอุ่นกว่าปกติ',
    ruleId: 2,
    deviceId: 'd1',
    signal: 'pt100_temp_c',
    value: 29.3,
    status: 'ACTIVE',
    clearTs: null,
    shopAck: null,
    ...over,
  }
}

const LOCK = alarm({
  id: 'lock',
  type: 'rule_65001',
  severity: 'CRITICAL',
  name: null,
  ruleId: 65001,
  signal: null,
  value: null,
  startTs: NOW - 38 * 60_000,
})

function pondTb(alarms: TbAlarm[], shopPhone: string | null = null) {
  return createFakeTb({
    snapshots: { d1: okSnapshot(NOW) },
    alarms: { d1: alarms },
    shop: { name: 'ร้านปลา', phone: shopPhone },
  })
}

function twoPonds(second: ReturnType<typeof okSnapshot> | null) {
  return createFakeTb({
    snapshots: { d1: okSnapshot(NOW), ...(second ? { d2: second } : {}) },
    alarms: { d1: [], d2: [] },
    ponds: [
      { id: 'd1', name: 'pond-1', label: 'บ่อหน้าบ้าน' },
      { id: 'd2', name: 'pond-2', label: 'บ่อหลังบ้าน' },
    ],
  })
}

test('alerts screen shows F tabs, unacked group (bad first) with ackAll, and acked/90d history', async () => {
  const tb = pondTb([alarm(), alarm({ id: 'ph-ack', type: 'rule_1', severity: 'WARNING', name: 'pH แกว่ง', acknowledged: true }), LOCK])
  tb.clearedAlarmList.d1 = [
    alarm({ id: 'c1', status: 'CLEARED', acknowledged: true, name: 'ค่า pH ต่ำกว่าปกติ', signal: 'water_ph', value: 6.8, startTs: NOW - 5 * 86_400_000, clearTs: NOW - 5 * 86_400_000 + 7_200_000 }),
  ]
  renderApp(tb, '/alerts')

  const tabs = await screen.findByRole('tablist', { name: 'หมวดแจ้งเตือน' })
  expect(within(tabs).getByRole('tab', { name: /เรื่องแจ้ง/ })).toHaveAttribute('aria-selected', 'true')
  expect(within(tabs).getByRole('tab', { name: 'กฎ' })).toBeInTheDocument()
  expect(within(tabs).getByRole('tab', { name: 'ช่องทาง' })).toBeInTheDocument()

  expect(await screen.findByRole('heading', { name: 'ใหม่' })).toBeInTheDocument()
  expect(screen.getByText('2 เรื่อง')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'รับทราบทั้งหมด' })).toBeEnabled()

  const newSec = screen.getByRole('region', { name: 'ใหม่' })
  const newRows = within(newSec).getAllByRole('button').filter((b) => b.classList.contains('row'))
  expect(newRows.map((el) => el.textContent)).toEqual([
    expect.stringContaining('ปั๊มน้ำถูกล็อก'),
    expect.stringContaining('น้ำอุ่นกว่าปกติ'),
  ])

  expect(screen.getByRole('heading', { name: 'รับทราบแล้ว' })).toBeInTheDocument()
  expect(screen.getByText('เก็บเรื่องย้อนหลัง 90 วัน')).toBeInTheDocument()
  expect(screen.getByText('pH แกว่ง')).toBeInTheDocument()
  expect(await screen.findByText('ค่า pH ต่ำกว่าปกติ pH 6.8')).toBeInTheDocument()
})

test('ackAll acknowledges eligible unacked alarms sequentially once and skips dry-run lock', async () => {
  const tb = pondTb([
    LOCK,
    alarm({ id: 'w1', ruleId: 13, name: 'น้ำอุ่น' }),
    alarm({ id: 'w2', ruleId: 14, name: 'ไฟตก' }),
  ])
  renderApp(tb, '/alerts')

  await userEvent.click(await screen.findByRole('button', { name: 'รับทราบทั้งหมด' }))
  await waitFor(() => expect(tb.acked).toEqual(['w1', 'w2']))
  expect(tb.rpcCalls.map((c) => c.params)).toEqual([{ id: 13 }, { id: 14 }])
})

test('ackAll reports failure reason cleanly without losing prior acks', async () => {
  const tb = pondTb([
    alarm({ id: 'w1', ruleId: 13, name: 'น้ำอุ่น' }),
    alarm({ id: 'w2', ruleId: 14, name: 'ไฟตก' }),
  ])
  let n = 0
  tb.onRpc('alarms.ack', () => (++n === 2 ? { ok: false, error: 'unavailable', reply: null } : { ok: true, reply: { ok: true } }))
  renderApp(tb, '/alerts')

  await userEvent.click(await screen.findByRole('button', { name: 'รับทราบทั้งหมด' }))
  await waitFor(() => expect(screen.getAllByText(phrase(/^รับทราบไม่สำเร็จ 1 เรื่อง/)).length).toBeGreaterThanOrEqual(1))
  expect(tb.acked).toEqual(['w1'])
})

test('filter chips filter by pond and severity, and clear restores all', async () => {
  const tb = twoPonds(okSnapshot(NOW))
  tb.alarms = {
    d1: [alarm({ id: 'a1', deviceId: 'd1', severity: 'MAJOR', name: 'น้ำอุ่นบ่อหน้า' })],
    d2: [alarm({ id: 'a2', deviceId: 'd2', severity: 'CRITICAL', ruleId: 15, name: 'ไฟดับบ่อหลัง' })],
  }
  renderApp(tb, '/alerts')
  await screen.findByText('น้ำอุ่นบ่อหน้า')

  // Pond filter sheet
  await userEvent.click(screen.getByRole('button', { name: 'บ่อ: ทุกบ่อ' }))
  const pondDlg = await screen.findByRole('dialog', { name: 'ดูบ่อไหน' })
  await userEvent.click(within(pondDlg).getByRole('radio', { name: /บ่อหน้าบ้าน/ }))
  expect(screen.getByText('น้ำอุ่นบ่อหน้า')).toBeInTheDocument()
  expect(screen.queryByText('ไฟดับบ่อหลัง')).toBeNull()

  // Severity filter makes match empty -> shows filter empty state + ล้างตัวกรอง
  await userEvent.click(screen.getByRole('button', { name: 'ระดับ: ทุกระดับ' }))
  const sevDlg = await screen.findByRole('dialog', { name: 'ดูระดับไหน' })
  await userEvent.click(within(sevDlg).getByRole('radio', { name: 'อันตราย' }))
  expect(await screen.findByText('ไม่มีเรื่องตามตัวกรองนี้')).toBeInTheDocument()

  await userEvent.click(screen.getAllByRole('button', { name: 'ล้างตัวกรอง' })[0])
  expect(await screen.findByText('ไฟดับบ่อหลัง')).toBeInTheDocument()
  expect(screen.getByText('น้ำอุ่นบ่อหน้า')).toBeInTheDocument()
})

test('cleared history paginates 30 rows per page with load-more and retries on error', async () => {
  const tb = pondTb([alarm()])
  tb.clearedAlarmList.d1 = Array.from({ length: 35 }, (_, i) =>
    alarm({
      id: `c-${i}`,
      status: 'CLEARED',
      acknowledged: true,
      name: `ประวัติ ${i + 1}`,
      signal: null,
      value: null,
      startTs: NOW - (i + 1) * 3_600_000,
      clearTs: NOW - (i + 1) * 3_600_000 + 60_000,
    }),
  )
  renderApp(tb, '/alerts')
  await screen.findByText('ประวัติ 30')
  expect(screen.queryByText('ประวัติ 35')).toBeNull()

  await userEvent.click(screen.getByRole('button', { name: 'โหลดเพิ่ม' }))
  expect(await screen.findByText('ประวัติ 35')).toBeInTheDocument()
})

test('history read error shows retry rather than empty', async () => {
  const tb = pondTb([alarm()])
  tb.clearedAlarms = async () => {
    throw new Error('down')
  }
  renderApp(tb, '/alerts')
  expect(await screen.findByText('โหลดประวัติไม่สำเร็จ')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
})

test('empty states report all healthy vs offline or stale ponds cleanly', async () => {
  const a = renderApp(twoPonds(okSnapshot(NOW)), '/alerts')
  expect(await screen.findByText('ไม่มีเรื่องค้าง')).toBeInTheDocument()
  expect(screen.getByText(phrase('ทุกบ่อปกติดี ถ้ามีเรื่องที่ต้องดู จะขึ้นที่นี่และที่หน้าบ่อ'))).toBeInTheDocument()
  a.unmount()

  const b = renderApp(twoPonds(offlineSnapshot(NOW)), '/alerts')
  expect(await screen.findByText(phrase('ไม่มีเรื่องค้าง แต่ยังไม่รู้สถานะบางบ่อ'))).toBeInTheDocument()
  expect(screen.getByText(phrase('ติดต่อ บ่อหลังบ้าน ไม่ได้'))).toBeInTheDocument()
  b.unmount()

  const stale = makeSnapshot({ telemetry: { pt100_temp_c: 26, water_ph: 7.6 }, server: { active: true } }, NOW - 10 * 60_000)
  const c = renderApp(twoPonds(stale), '/alerts')
  expect(await screen.findByText(phrase('ไม่มีเรื่องค้าง แต่ยังไม่รู้สถานะบางบ่อ'))).toBeInTheDocument()
  expect(screen.getByText(phrase('บ่อหลังบ้าน ค่าเก่า ยังไม่รู้สถานะตอนนี้'))).toBeInTheDocument()
  c.unmount()
})

test('a failed active alarms load says โหลดข้อมูลไม่สำเร็จ and offers retry', async () => {
  const tb = pondTb([])
  tb.activeAlarms = async () => {
    throw new Error('down')
  }
  renderApp(tb, '/alerts')
  expect(await screen.findByText('โหลดข้อมูลไม่สำเร็จ')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ลองใหม่' })).toBeInTheDocument()
})

test('detail screen shows 3 sections (happened, boardDid, whatNext), graph link to own pond, acks, and turns into รับทราบแล้ว', async () => {
  const tb = createFakeTb({
    snapshots: { d1: okSnapshot(NOW), d2: lockedSnapshot(NOW) },
    alarms: { d1: [alarm()], d2: [] },
    ponds: [
      { id: 'd1', name: 'pond-1', label: 'บ่อหน้าบ้าน' },
      { id: 'd2', name: 'pond-2', label: 'บ่อหลังบ้าน' },
    ],
    shop: { name: 'ร้านปลา', phone: '081-234-5678' },
  })
  renderApp(tb, '/alerts/warm')

  expect(await screen.findByRole('heading', { name: 'เกิดอะไรขึ้น' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'บอร์ดทำอะไรไปแล้ว' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'ควรทำอะไรต่อ' })).toBeInTheDocument()
  expect(screen.getByText(phrase(`น้ำอุ่นกว่าปกติ · ค่าที่บอร์ดเห็น 29.3° · ตั้งแต่ ${clockText(NOW - 30 * 60_000)}`))).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'ติดต่อเลย' })).toHaveAttribute('href', '/settings/contact')

  await userEvent.click(screen.getByRole('button', { name: 'รับทราบ' }))
  await waitFor(() => expect(tb.acked).toEqual(['warm']))

  await userEvent.click(screen.getByRole('button', { name: /ดูกราฟค่าน้ำ/ }))
  expect(await screen.findByRole('button', { name: /กราฟ.*บ่อหน้าบ้าน/ })).toBeInTheDocument()
})

test('detail of dry-run alarm offers unlock -> working screen, and respects wait/offline/cleared states', async () => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) }, alarms: { d1: [LOCK] }, shop: { name: 'ร้านปลา', phone: '081-234-5678' } })
  const a = renderApp(tb, '/alerts/lock')
  await screen.findByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })
  expect(screen.getByRole('heading', { name: 'บอร์ดทำอะไรไปแล้ว' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }))
  await waitFor(() => expect(tb.rpcCalls.map((c) => c.method)).toContain('pump.start'))
  expect(await screen.findByRole('heading', { name: 'กำลังปลดล็อกปั๊ม' })).toBeInTheDocument()
  a.unmount()

  const waitSnap = makeSnapshot({ telemetry: { pt100_temp_c: 26, water_ph: 7.6, dry_run_state: 'wait', relay1_on: false, flow_on: false }, server: { active: true } }, NOW)
  const b = renderApp(createFakeTb({ snapshots: { d1: waitSnap }, alarms: { d1: [LOCK] } }), '/alerts/lock')
  expect(await screen.findByText(phrase('ปั๊มกำลังรอลองใหม่เอง รอให้ครบเวลาก่อน'))).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })).toBeNull()
  b.unmount()

  const offSnap = makeSnapshot({ telemetry: { pt100_temp_c: 26, water_ph: 7.6, dry_run_state: 'locked', relay1_on: false, flow_on: false }, server: { active: false } }, NOW)
  const c = renderApp(createFakeTb({ snapshots: { d1: offSnap }, alarms: { d1: [LOCK] } }), '/alerts/lock')
  expect(await screen.findByText(phrase('ติดต่อบ่อไม่ได้ตอนนี้ สั่งไม่ได้'))).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })).toBeDisabled()
  c.unmount()
})

test('detail of cleared or unknown alarm shows clear state and returns to /alerts', async () => {
  const tb = pondTb([])
  tb.clearedAlarmList.d1 = [alarm({ id: 'gone', status: 'CLEARED', startTs: NOW - 3_600_000, clearTs: NOW - 1_800_000 })]
  const a = renderApp(tb, '/alerts/gone')
  expect(await screen.findByRole('heading', { name: 'เรื่องนี้กลับมาปกติแล้ว' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'กลับไปแจ้งเตือน' }))
  expect(await screen.findByText('ไม่มีเรื่องค้าง')).toBeInTheDocument()
  a.unmount()

  renderApp(pondTb([]), '/alerts/nope')
  expect(await screen.findByRole('heading', { name: 'ไม่พบเรื่องนี้ในรายการที่ยังค้าง' })).toBeInTheDocument()
  expect(document.querySelector('.f .empty .t-temp, .f .empty .t-guard')).toBeNull()
})

test('narrow (900px) renders DataTable and opens Drawer on row click without nested AppShell', async () => {
  const tb = pondTb([alarm({ id: 'w1', name: 'น้ำอุ่น' })])
  const { container, router } = renderApp(tb, '/alerts', { layout: 'narrow' })

  const grid = await screen.findByRole('grid', { name: 'เรื่องแจ้ง' })
  expect(screen.queryByRole('dialog')).toBeNull()
  await userEvent.click(within(grid).getByText('น้ำอุ่น'))

  const dlg = await screen.findByRole('dialog', { name: 'น้ำอุ่น' })
  expect(router.state.location.pathname).toBe('/alerts/w1')
  expect(within(dlg).getByRole('heading', { name: 'เกิดอะไรขึ้น' })).toBeInTheDocument()
  expect(container.querySelectorAll('.drw .tbar')).toHaveLength(0)
})

test('desk (1280px) renders DataTable + Inspector auto-selecting first alarm, switching on click without nested AppShell', async () => {
  const tb = pondTb([
    alarm({ id: 'a1', name: 'น้ำอุ่น', severity: 'MAJOR' }),
    alarm({ id: 'a2', ruleId: 13, name: 'น้ำล้น', severity: 'CRITICAL', startTs: NOW - 60_000 }),
  ])
  const { container } = renderApp(tb, '/alerts', { layout: 'desk' })

  const grid = await screen.findByRole('grid', { name: 'เรื่องแจ้ง' })
  const insp = await screen.findByRole('complementary', { name: 'น้ำล้น' })
  expect(within(insp).getByRole('heading', { name: 'เกิดอะไรขึ้น' })).toBeInTheDocument()
  expect(container.querySelectorAll('.insp .tbar')).toHaveLength(0)
  expect(container.querySelectorAll('header')).toHaveLength(1)

  await userEvent.click(within(grid).getByText('น้ำอุ่น'))
  await waitFor(() => expect(screen.getByRole('complementary', { name: 'น้ำอุ่น' })).toBeInTheDocument())
})

test('alert screens pass axe across phone and desk layouts', async () => {
  const tb = pondTb([alarm(), LOCK])
  tb.clearedAlarmList.d1 = [alarm({ id: 'c1', status: 'CLEARED', acknowledged: true, startTs: NOW - 3_600_000, clearTs: NOW - 1_800_000 })]

  const phoneList = renderApp(tb, '/alerts', { layout: 'phone' })
  await screen.findByRole('button', { name: 'รับทราบทั้งหมด' })
  expect(await axe(phoneList.container)).toHaveNoViolations()
  phoneList.unmount()

  const phoneDetail = renderApp(tb, '/alerts/warm', { layout: 'phone' })
  await screen.findByRole('heading', { name: 'เกิดอะไรขึ้น' })
  expect(await axe(phoneDetail.container)).toHaveNoViolations()
  phoneDetail.unmount()

  const deskList = renderApp(tb, '/alerts', { layout: 'desk' })
  await screen.findByRole('complementary', { name: 'ปั๊มน้ำถูกล็อก' })
  expect(await axe(deskList.container)).toHaveNoViolations()
  deskList.unmount()

  const emptyDesk = renderApp(pondTb([]), '/alerts', { layout: 'desk' })
  await screen.findByText('ไม่มีเรื่องค้าง')
  expect(await axe(emptyDesk.container)).toHaveNoViolations()
})

test('the alerts tab badge and pond bell box count unacknowledged alarms across ponds', async () => {
  const tb = createFakeTb({
    ponds: [{ id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' }, { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' }],
    snapshots: { d1: okSnapshot(NOW), d2: okSnapshot(NOW) },
    alarms: { d1: [alarm({ id: 'a' }), alarm({ id: 'b', acknowledged: true })], d2: [alarm({ id: 'c', deviceId: 'd2' })] },
  })
  const g = renderApp(tb, '/graph')
  expect(await screen.findByRole('button', { name: /^แจ้งเตือน\s*2$/ })).toBeInTheDocument()
  g.unmount()

  const { router } = renderApp(tb, '/pond/d1')
  await userEvent.click(await screen.findByRole('button', { name: 'แจ้งเตือน 2 เรื่องใหม่' }))
  await userEvent.click(await screen.findByRole('link', { name: /^ดูทั้งหมด/ }))
  expect(router.state.location.pathname).toBe('/alerts')
})

test('failed ack suppresses done toast and retry success shows it; staff cannot ack customer alerts; desk ignores cleared auto-select', async () => {
  const tb = createFakeTb({
    ponds: [{ id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' }],
    snapshots: { d1: okSnapshot(NOW) },
    alarms: { d1: [alarm({ id: 'a1' })] },
  })
  let failAck = true
  tb.onRpc('alarms.ack', () => (failAck ? { ok: false, error: 'unavailable', reply: null } : { ok: true, reply: { ok: true } }))
  const first = renderApp(tb, '/alerts/a1')
  await userEvent.click(await screen.findByRole('button', { name: 'รับทราบ' }))
  expect(await screen.findByText(phrase(/บอร์ดยังไม่พร้อม/))).toBeInTheDocument()
  expect(screen.queryByRole('status', { name: 'รับทราบแล้ว' })).toBeNull()
  expect(screen.queryByText('รับทราบแล้ว')).toBeNull()

  failAck = false
  await userEvent.click(screen.getByRole('button', { name: 'รับทราบ' }))
  expect(await screen.findByText('รับทราบแล้ว')).toBeInTheDocument()
  first.unmount()

  // Staff role is redirected away from customer /alerts and /alerts/:alarmId to /shop
  const staffTb = createFakeTb({
    user: OWNER,
    ponds: [{ id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' }],
    snapshots: { d1: okSnapshot(NOW) },
    alarms: { d1: [alarm({ id: 'a1' })] },
  })
  const staffFeed = renderApp(staffTb, '/alerts')
  await waitFor(() => expect(staffFeed.router.state.location.pathname).toBe('/shop'))
  expect(screen.queryByRole('button', { name: 'รับทราบทั้งหมด' })).toBeNull()
  staffFeed.unmount()

  const staffDetail = renderApp(staffTb, '/alerts/a1')
  await waitFor(() => expect(staffDetail.router.state.location.pathname).toBe('/shop'))
  expect(screen.queryByRole('button', { name: 'รับทราบ' })).toBeNull()
  staffDetail.unmount()

  // Desk with only cleared history does not auto-select a cleared alarm into Inspector
  const clearedOnly = createFakeTb({
    ponds: [{ id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' }],
    snapshots: { d1: okSnapshot(NOW) },
    alarms: { d1: [] },
  })
  clearedOnly.clearedAlarmList.d1 = [alarm({ id: 'c1', status: 'CLEARED', acknowledged: true, clearTs: NOW - 60_000 })]
  renderApp(clearedOnly, '/alerts', { layout: 'desk' })
  await screen.findByRole('grid', { name: 'เรื่องแจ้ง' })
  expect(screen.queryByRole('complementary')).toBeNull()
})

describe('impersonation safety confirmations and telegram warning', () => {
  const IMP_META = {
    userId: 'u1',
    customerId: 'c1',
    label: 'คุณสมชาย',
    email: 'somchai@gmail.com',
    returnTo: '/shop/customers/c1',
  }

  test('AlertDetailScreen asks for confirmation before ack while impersonating', async () => {
    const tb = pondTb([alarm({ id: 'a1' })])
    tb.impersonationMeta = IMP_META
    tb.ownerAfterExit = OWNER
    renderApp(tb, '/alerts/a1', { layout: 'phone' })
    await userEvent.click(await screen.findByRole('button', { name: 'รับทราบ' }))
    const dialog = await screen.findByRole('dialog', { name: 'รับทราบในนามลูกค้า?' })
    expect(dialog).toHaveTextContent('จะบันทึกชื่อผู้รับทราบเป็น คุณสมชาย')
    expect(tb.acked).toEqual([])

    await userEvent.click(within(dialog).getByRole('button', { name: 'ยกเลิก' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(tb.acked).toEqual([])

    await userEvent.click(screen.getByRole('button', { name: 'รับทราบ' }))
    const dialog2 = await screen.findByRole('dialog', { name: 'รับทราบในนามลูกค้า?' })
    await userEvent.click(within(dialog2).getByRole('button', { name: 'รับทราบในนามลูกค้า' }))
    await waitFor(() => expect(tb.acked).toEqual(['a1']))
  })

  test('AlertsFeedTab asks for confirmation before ackAll while impersonating', async () => {
    const tb = pondTb([alarm({ id: 'a1' }), alarm({ id: 'a2', ruleId: 3, type: 'rule_3' })])
    tb.impersonationMeta = IMP_META
    tb.ownerAfterExit = OWNER
    renderApp(tb, '/alerts', { layout: 'desk' })
    await userEvent.click(await screen.findByRole('button', { name: 'รับทราบทั้งหมด' }))
    const dialog = await screen.findByRole('dialog', { name: 'รับทราบในนามลูกค้า?' })
    expect(dialog).toHaveTextContent('จะบันทึกชื่อผู้รับทราบเป็น คุณสมชาย')
    expect(tb.acked).toEqual([])

    await userEvent.click(within(dialog).getByRole('button', { name: 'รับทราบในนามลูกค้า' }))
    await waitFor(() => expect(tb.acked).toHaveLength(2))
  })

  test('TelegramLinkScreen warns against linking owner personal Telegram while impersonating', async () => {
    const tb = pondTb([])
    tb.impersonationMeta = IMP_META
    tb.ownerAfterExit = OWNER
    renderApp(tb, '/alerts/telegram', { layout: 'phone' })
    expect(
      await screen.findByText(phrase('กำลังจัดการบัญชีของ คุณสมชาย — ระวังอย่าเชื่อม Telegram ส่วนตัวของคุณเข้าบัญชีลูกค้า')),
    ).toBeInTheDocument()
  })
})
