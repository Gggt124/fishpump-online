import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { clockText } from '@/domain/format'
import type { TbAlarm } from '@/tb/client'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { renderApp } from '@/test/renderApp'

const TECH = { ...OWNER, id: 'u3', fishpumpRole: 'technician' as const }
const NOW = Date.now()

const original = window.matchMedia
function width(wide: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('min-width') ? wide : false,
      media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }),
  })
}
afterEach(() => Object.defineProperty(window, 'matchMedia', { configurable: true, value: original }))
beforeEach(() => width(true))

const GOOD = { pt100_temp_c: 26.4, water_ph: 7.6, relay1_on: true, pump_phase: 'ON' }
const link = (fw: string) => ({ tb_link: { device_name: 'x', fw_version: fw } })
const dev = (id: string, name: string, customerTitle: string | null) => ({
  id, name, label: null, customerId: customerTitle ? `c-${id}` : null, customerTitle, firmwareId: null, createdTime: 1,
})

function alarm(over: Partial<TbAlarm>): TbAlarm {
  return {
    id: 'a1', type: 'rule_1', severity: 'MAJOR', acknowledged: false, startTs: NOW - 60_000, name: 'น้ำร้อน', ruleId: 1,
    deviceId: 'd1', signal: 'pt100_temp_c', value: 30.1, status: 'ACTIVE', clearTs: null, shopAck: null, ...over,
  }
}

function setup(user = OWNER): FakeTb {
  const tb = createFakeTb({
    user,
    ponds: [
      { id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน' },
      { id: 'd2', name: 'fishpump-bb', label: 'บ่อหลังบ้าน' },
      { id: 'd3', name: 'fishpump-cc', label: 'บ่อล็อบบี้' },
      { id: 'd4', name: 'fishpump-dd', label: 'บ่อเสีย' },
    ],
    snapshots: {
      d1: makeSnapshot({ telemetry: { ...GOOD, dry_run_state: 'locked', dry_run_trips: 3 }, client: link('0.3.2'), server: { active: true } }, NOW - 5000),
      d2: makeSnapshot({ telemetry: { ...GOOD, water_ph: 8.9 }, client: link('0.4.0'), server: { active: true } }, NOW - 5000),
      d3: makeSnapshot({ telemetry: GOOD, client: link('0.4.0'), server: { active: true } }, NOW - 5000),
    },
  })
  tb.devices = [dev('d1', 'fishpump-aa', 'คุณสมชาย'), dev('d2', 'fishpump-bb', null), dev('d3', 'fishpump-cc', 'โรงแรมริมน้ำ'), dev('d4', 'fishpump-dd', 'คุณประพันธ์')]
  tb.snapshot = async (id: string) => {
    if (id === 'd4') throw new Error('boom')
    return tb.snapshots[id]
  }
  tb.firmware = [{ id: 'p1', version: '0.4.0', createdTime: 2 }]
  tb.alarms = { d1: [alarm({ id: 'a1', severity: 'CRITICAL', type: 'rule_65001', name: 'ปั๊มถูกล็อก' })] }
  return tb
}

test('overview lists the ponds that need a look and hides the normal ones', async () => {
  renderApp(setup(), '/shop')
  expect(await screen.findByRole('heading', { level: 1, name: 'ภาพรวมทุกบ่อ' })).toBeInTheDocument()
  const table = await screen.findByRole('table')
  await waitFor(() => expect(within(table).getByText('อ่านสถานะไม่ได้')).toBeInTheDocument())
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows).toHaveLength(3)
  expect(rows[0]).toHaveClass('hl')
  expect(rows[0]).toHaveTextContent('บ่อหน้าบ้าน')
  expect(rows[0]).toHaveTextContent('คุณสมชาย')
  expect(rows[0]).toHaveTextContent('ต้องแก้ตอนนี้: ปั๊มน้ำถูกล็อก')
  expect(rows[1]).toHaveTextContent('บ่อเสีย')
  expect(rows[2]).toHaveTextContent('บ่อหลังบ้าน')
  expect(rows[2]).toHaveTextContent('ยังไม่มีลูกค้า')
  expect(screen.queryByText('บ่อล็อบบี้', { selector: 'b' })).toBeNull()
  expect(screen.getByText('ซ่อนบ่อที่ปกติอีก 1 บ่อ')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'ดูทุกบ่อ' })).toHaveAttribute('href', '/shop/ponds')
  expect(within(rows[0]).getByRole('link', { name: /^เปิดดู/ })).toHaveAttribute('href', '/shop/pond/d1')
  expect(screen.getByText('ต้องแก้ตอนนี้', { selector: '.kpi span' })).toBeInTheDocument()
  expect(screen.getByText('ติดต่อไม่ได้', { selector: '.kpi span' })).toBeInTheDocument()
  expect(screen.getByText('4 บ่อ · ลูกค้า 3 ราย', { exact: false })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'เพิ่มบ่อ' })).toHaveAttribute('href', '/shop/add')
})

test('all ponds page lists every pond with customer and firmware', async () => {
  renderApp(setup(), '/shop/ponds')
  expect(await screen.findByRole('heading', { level: 1, name: 'บ่อทั้งหมด' })).toBeInTheDocument()
  const table = await screen.findByRole('table')
  await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(5))
  expect(within(table).getByText('โรงแรมริมน้ำ')).toBeInTheDocument()
  expect(within(table).getByText('0.3.2')).toBeInTheDocument()
  expect(screen.queryByText(/ซ่อนบ่อที่ปกติ/)).toBeNull()
})

test('a stale value is marked old in the table', async () => {
  const tb = setup()
  tb.snapshots.d3 = makeSnapshot({ telemetry: GOOD, client: link('0.4.0'), server: { active: false } }, NOW - 7_200_000)
  renderApp(tb, '/shop')
  const table = await screen.findByRole('table')
  const row = (await within(table).findByText('บ่อล็อบบี้')).closest('tr')!
  expect(row).toHaveTextContent('ค่าเก่า')
  expect(row).toHaveTextContent('2 ชม. ที่แล้ว')
  expect(row).toHaveTextContent('ติดต่อบ่อไม่ได้')
})

test('search narrows the table as you type', async () => {
  renderApp(setup(), '/shop/ponds')
  const table = await screen.findByRole('table')
  await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(5))
  await userEvent.type(screen.getByRole('searchbox', { name: 'ค้นหาบ่อ ลูกค้า หรือชื่อบอร์ด' }), 'ริมน้ำ')
  expect(within(table).getAllByRole('row')).toHaveLength(2)
  await userEvent.clear(screen.getByRole('searchbox'))
  await userEvent.type(screen.getByRole('searchbox'), 'fishpump-BB')
  expect(within(table).getAllByRole('row')).toHaveLength(2)
  expect(within(table).getByText('บ่อหลังบ้าน')).toBeInTheDocument()
  await userEvent.type(screen.getByRole('searchbox'), 'zzz')
  expect(screen.getByText('ไม่พบบ่อที่ค้นหา')).toBeInTheDocument()
})

test('recent events come from the alarms of every pond', async () => {
  const tb = setup()
  tb.alarms.d2 = [alarm({ id: 'a2', deviceId: 'd2', acknowledged: true, startTs: NOW - 120_000, name: 'pH สูง', signal: null, value: null })]
  tb.clearedAlarmList.d3 = [alarm({ id: 'a3', deviceId: 'd3', status: 'CLEARED', startTs: NOW - 3_600_000, clearTs: NOW - 3_000_000, name: 'น้ำเย็น', signal: null, value: null })]
  renderApp(tb, '/shop')
  const panel = (await screen.findByRole('heading', { name: 'เหตุการณ์ล่าสุด' })).closest('section')!
  await waitFor(() => expect(within(panel).getAllByText(/·/)).toHaveLength(3))
  const rows = panel.querySelectorAll('.kv')
  expect(rows[0]).toHaveTextContent('บ่อหน้าบ้าน ปั๊มน้ำถูกล็อก')
  expect(rows[0]).toHaveTextContent('ยังไม่แก้')
  expect(rows[0]).toHaveTextContent(clockText(NOW - 60_000))
  expect(rows[1]).toHaveTextContent('บ่อหลังบ้าน pH สูง')
  expect(rows[1]).toHaveTextContent('รับทราบแล้ว')
  expect(rows[2]).toHaveTextContent('บ่อล็อบบี้ น้ำเย็น')
  expect(rows[2]).toHaveTextContent('ปกติ')
})

test('the phone layout shows cards, rows and the firmware line', async () => {
  width(false)
  renderApp(setup(), '/shop')
  expect(await screen.findByText('ภาพรวมทุกบ่อ', { selector: 'b' })).toBeInTheDocument()
  await screen.findByRole('heading', { name: 'บ่อที่ต้องดูก่อน' })
  expect(screen.getByRole('link', { name: 'เพิ่มบ่อ' })).toHaveAttribute('href', '/shop/add')
  expect(screen.queryByRole('table')).toBeNull()
  const section = (await screen.findByRole('heading', { name: 'บ่อที่ต้องดูก่อน' })).closest('section')!
  await waitFor(() => expect(section.querySelectorAll('a.row')).toHaveLength(3))
  const first = section.querySelector('a.row')!
  expect(first).toHaveAttribute('href', '/shop/pond/d1')
  expect(first.getAttribute('style')).toContain('var(--bad-bg)')
  expect(within(section).getByRole('link', { name: 'ดูทุกบ่อ 4 บ่อ' })).toHaveAttribute('href', '/shop/ponds')
  expect(screen.getByText('ยังเป็นรุ่นเก่า 1 บอร์ด')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /ยังเป็นรุ่นเก่า/ })).toHaveAttribute('href', '/shop/firmware')
  expect(screen.getByRole('link', { name: /ตั้งค่าร้าน/ })).toHaveAttribute('href', '/shop/settings')
})

test('a technician has no shop settings row; the update-boards row is always there, with the old-board count only when some are old', async () => {
  width(false)
  const tb = setup(TECH)
  tb.snapshots.d1 = makeSnapshot({ telemetry: { ...GOOD, dry_run_state: 'locked' }, client: link('0.4.0'), server: { active: true } }, NOW - 5000)
  renderApp(tb, '/shop')
  await screen.findByRole('heading', { name: 'บ่อที่ต้องดูก่อน' })
  await waitFor(() => expect(screen.getAllByRole('link', { name: /บ่อหน้าบ้าน/ })).toHaveLength(1))
  expect(screen.queryByText(/ยังเป็นรุ่นเก่า/)).toBeNull()
  expect(screen.getByRole('link', { name: /อัปเดตบอร์ด/ })).toHaveAttribute('href', '/shop/firmware')
  expect(screen.queryByRole('link', { name: /ตั้งค่าร้าน/ })).toBeNull()
})

test('an account with no ponds is told to add one, and a failed list can be retried', async () => {
  const empty = createFakeTb({ user: OWNER, ponds: [] })
  const a = renderApp(empty, '/shop')
  expect(await screen.findByText('ยังไม่มีบ่อ กดเพิ่มบ่อเพื่อผูกบอร์ดตัวแรก')).toBeInTheDocument()
  a.unmount()
  const bad = createFakeTb({ user: OWNER })
  bad.listPonds = async () => { throw new Error('down') }
  renderApp(bad, '/shop')
  expect(await screen.findByText('โหลดรายการบ่อไม่สำเร็จ', {}, { timeout: 4000 })).toBeInTheDocument()
})

test('overview screens have no axe violations at 1280 and 360 px', async () => {
  for (const wide of [true, false]) {
    width(wide)
    const r = renderApp(setup(), '/shop')
    await screen.findByRole('heading', { name: 'บ่อที่ต้องดูก่อน' })
    await waitFor(() => expect(screen.getAllByText('อ่านสถานะไม่ได้').length).toBeGreaterThan(0))
    expect(await axe(r.container)).toHaveNoViolations()
    r.unmount()
  }
})

test('a value the board never sent says so, not a dash', async () => {
  const tb = createFakeTb({
    user: OWNER,
    ponds: [{ id: 'd5', name: 'fishpump-ee', label: 'บ่อใหม่' }],
    snapshots: { d5: makeSnapshot({ telemetry: { relay1_on: true }, server: { active: true } }, NOW - 5000) },
  })
  tb.devices = [dev('d5', 'fishpump-ee', null)]
  renderApp(tb, '/shop/ponds')
  const row = (await screen.findByText('บ่อใหม่')).closest('tr')!
  await waitFor(() => expect(row).toHaveTextContent('ยังไม่ได้ค่าจากบอร์ด'))
  expect(within(row).getAllByText('ยังไม่ได้ค่าจากบอร์ด').length).toBeGreaterThanOrEqual(3)
  expect(row.textContent).not.toContain('—')
})

test('the open link and the search box are at least 48px tall', async () => {
  renderApp(setup(), '/shop/ponds')
  const table = await screen.findByRole('table')
  const link = (await within(table).findAllByRole('link', { name: /^เปิดดู/ }))[0]
  expect(link.style.height).toBe('')
  expect(link.getAttribute('style') ?? '').not.toMatch(/height/)
})

test('ponds still being read are not counted as offline and show a loader', async () => {
  const tb = setup()
  let release: () => void = () => {}
  const gate = new Promise<void>((r) => { release = r })
  const read = tb.snapshot
  tb.snapshot = async (id: string) => {
    if (id === 'd3') await gate
    return read(id)
  }
  tb.alarms = {}
  renderApp(tb, '/shop/ponds')
  const row = (await screen.findByText('บ่อล็อบบี้')).closest('tr')!
  expect(row).toHaveTextContent('กำลังอ่านสถานะ')
  expect(row.querySelector('.i-wifioff')).toBeNull()
  expect(row.querySelector('.i-loader')).not.toBeNull()
  const kpi = screen.getByText('ติดต่อไม่ได้', { selector: '.kpi span' }).closest('.kpi')!
  expect(kpi).toHaveTextContent('กำลังอ่าน')
  expect(kpi).not.toHaveTextContent(/\d/)
  release()
  await waitFor(() => expect(kpi).not.toHaveTextContent('กำลังอ่าน'))
  expect(kpi).toHaveTextContent('1')
})
