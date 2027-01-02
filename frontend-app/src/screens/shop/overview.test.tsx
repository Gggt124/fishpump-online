import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { axe } from 'vitest-axe'
import { clockText } from '@/domain/format'
import type { TbAlarm } from '@/tb/client'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const NOW = Date.now()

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

function setupManyNormal(): FakeTb {
  const ponds = [
    { id: 'd1', name: 'fishpump-01', label: 'บ่อหน้าบ้าน' },
    { id: 'n1', name: 'fishpump-n1', label: 'บ่อปกติ 1' },
    { id: 'n2', name: 'fishpump-n2', label: 'บ่อปกติ 2' },
    { id: 'n3', name: 'fishpump-n3', label: 'บ่อปกติ 3' },
    { id: 'n4', name: 'fishpump-n4', label: 'บ่อปกติ 4' },
    { id: 'n5', name: 'fishpump-n5', label: 'บ่อปกติ 5' },
    { id: 'n6', name: 'fishpump-n6', label: 'บ่อปกติ 6' },
    { id: 'n7', name: 'fishpump-n7', label: 'บ่อปกติ 7' },
  ]
  const snapshots = Object.fromEntries(
    ponds.map((p) => [
      p.id,
      makeSnapshot(
        {
          telemetry: p.id === 'd1' ? { ...GOOD, dry_run_state: 'locked' } : GOOD,
          client: link('0.4.0'),
          server: { active: true },
        },
        NOW - 5000,
      ),
    ]),
  )
  const tb = createFakeTb({ user: OWNER, ponds, snapshots })
  tb.devices = ponds.map((p) => dev(p.id, p.name, 'คุณสมชาย'))
  tb.firmware = [{ id: 'p1', version: '0.4.0', createdTime: 2 }]
  return tb
}

function expectTrailingIcon(button: HTMLElement, label: string) {
  const kids = Array.from(button.childNodes).filter((n) => n.nodeType !== Node.TEXT_NODE || n.textContent?.trim())
  expect(kids.length).toBe(2)
  expect(kids[0].textContent).toBe(label)
  expect((kids[1] as Element).tagName.toLowerCase()).toBe('svg')
}

describe('ShopPondsScreen (/shop)', () => {
  test('desk renders PageHeader, 4 FilterTiles toggling on tap/untap, DataTable, trailing-arrow CTAs, and zero-filter empty state', async () => {
    const tb = setup()
    const { router } = renderApp(tb, '/shop', { layout: 'desk' })

    expect(await screen.findByRole('heading', { level: 1, name: 'บ่อทั้งหมด' })).toBeInTheDocument()
    const grid = await screen.findByRole('grid')
    await waitFor(() => expect(within(grid).getByText('อ่านสถานะไม่ได้')).toBeInTheDocument())

    // Outdated firmware banner ("บอร์ดรุ่นใหม่ ..." + "อัปเดต →" -> /shop/settings/firmware)
    expect(screen.getByText(/บอร์ดรุ่นใหม่ 0\.4\.0/)).toBeInTheDocument()
    const updBtn = screen.getByRole('button', { name: 'อัปเดต' })
    expectTrailingIcon(updBtn, 'อัปเดต')

    // "ทั้งหมด →" CTA in ต้องดูตอนนี้ also places its arrow after the label
    const allAlertsBtn = screen.getByRole('button', { name: 'ทั้งหมด' })
    expectTrailingIcon(allAlertsBtn, 'ทั้งหมด')

    // 4 FilterTiles with counts
    const filters = screen.getByRole('group', { name: 'กรองตามสถานะ' })
    const badTile = within(filters).getByRole('button', { name: /อันตราย 1/ })
    const warnTile = within(filters).getByRole('button', { name: /เตือน 1/ })
    const offTile = within(filters).getByRole('button', { name: /ไม่ตอบ 1/ })
    const okTile = within(filters).getByRole('button', { name: /ปกติ 1/ })
    for (const tile of [badTile, warnTile, offTile, okTile]) {
      expect(tile).toHaveAttribute('aria-pressed', 'false')
    }

    // All 4 ponds shown initially (grouped ต้องดูก่อน / ปกติ)
    expect(within(grid).getByText('บ่อหน้าบ้าน')).toBeInTheDocument()
    expect(within(grid).getByText('บ่อหลังบ้าน')).toBeInTheDocument()
    expect(within(grid).getByText('บ่อล็อบบี้')).toBeInTheDocument()
    expect(within(grid).getByText('บ่อเสีย')).toBeInTheDocument()
    expect(within(grid).getByText('ยังไม่มีลูกค้า')).toBeInTheDocument()

    // Tap filter tile -> filters table
    await userEvent.click(warnTile)
    expect(warnTile).toHaveAttribute('aria-pressed', 'true')
    expect(within(grid).getByText('บ่อหลังบ้าน')).toBeInTheDocument()
    expect(within(grid).queryByText('บ่อหน้าบ้าน')).toBeNull()
    expect(within(grid).queryByText('บ่อล็อบบี้')).toBeNull()

    // Untap filter tile -> restores all rows
    await userEvent.click(warnTile)
    expect(warnTile).toHaveAttribute('aria-pressed', 'false')
    expect(within(grid).getByText('บ่อหน้าบ้าน')).toBeInTheDocument()
    expect(within(grid).getByText('บ่อล็อบบี้')).toBeInTheDocument()

    // Clicking อัปเดต navigates to /shop/settings/firmware
    await userEvent.click(updBtn)
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/settings/firmware'))
  })

  test('filtering by a 0-count status tile shows filter-specific empty message and ดูทุกบ่อ reset', async () => {
    const tb = createFakeTb({
      user: OWNER,
      ponds: [{ id: 'd3', name: 'fishpump-cc', label: 'บ่อล็อบบี้' }],
      snapshots: { d3: makeSnapshot({ telemetry: GOOD, client: link('0.4.0'), server: { active: true } }, NOW - 5000) },
    })
    tb.devices = [dev('d3', 'fishpump-cc', 'โรงแรมริมน้ำ')]
    renderApp(tb, '/shop', { layout: 'desk' })

    const filters = await screen.findByRole('group', { name: 'กรองตามสถานะ' })
    const badZero = within(filters).getByRole('button', { name: /อันตราย 0/ })
    await userEvent.click(badZero)

    expect(screen.getByText(phrase('ไม่มีบ่อในสถานะนี้'))).toBeInTheDocument()
    expect(screen.queryByText(phrase('ไม่พบบ่อที่ค้นหา'))).toBeNull()

    // Reset via empty-state "ดูทุกบ่อ" action
    const emptyBox = screen.getByText(phrase('ไม่มีบ่อในสถานะนี้')).closest('.empty') as HTMLElement
    await userEvent.click(within(emptyBox).getByRole('button', { name: 'ดูทุกบ่อ' }))
    expect(within(screen.getByRole('grid')).getByText('บ่อล็อบบี้')).toBeInTheDocument()
  })

  test('narrow hides ติดต่อล่าสุด and รุ่นบอร์ด columns via hideNarrow and renders ต้องดูตอนนี้ panel', async () => {
    renderApp(setup(), '/shop', { layout: 'narrow' })

    const grid = await screen.findByRole('grid')
    const root = document.querySelector('[data-layout="narrow"]')
    expect(root).not.toBeNull()
    await waitFor(() => expect(within(grid).getByText('บ่อหน้าบ้าน')).toBeInTheDocument())

    const headers = within(grid).getAllByRole('columnheader')
    const headerByText = (text: string) => headers.find((h) => h.textContent === text)
    expect(headerByText('บ่อ')).not.toHaveClass('hn')
    expect(headerByText('สถานะ')).not.toHaveClass('hn')
    expect(headerByText('น้ำ')).not.toHaveClass('hn')
    expect(headerByText('pH')).not.toHaveClass('hn')
    expect(headerByText('ปั๊มน้ำ')).not.toHaveClass('hn')
    expect(headerByText('ติดต่อล่าสุด')).toHaveClass('hn')
    expect(headerByText('รุ่นบอร์ด')).toHaveClass('hn')

    const attention = screen.getByRole('group', { name: /ต้องดูตอนนี้ · 1/ })
    expect(within(attention).getByRole('link', { name: 'เปิดบ่อ' })).toHaveAttribute('href', '/shop/pond/d1')
    expect(within(attention).getByRole('button', { name: 'รับทราบ' })).toBeInTheDocument()
  })

  test('desk right panel "ต้องดูตอนนี้ · n" shows เปิดบ่อ link and รับทราบ calling ackShopAlarm without ackAlarm', async () => {
    const tb = setup()
    tb.alarms.d2 = [alarm({ id: 'a2', deviceId: 'd2', acknowledged: true, startTs: NOW - 120_000, name: 'pH สูง', signal: null, value: null })]
    tb.clearedAlarmList.d3 = [alarm({ id: 'a3', deviceId: 'd3', status: 'CLEARED', startTs: NOW - 3_600_000, clearTs: NOW - 3_000_000, name: 'น้ำเย็น', signal: null, value: null })]

    renderApp(tb, '/shop', { layout: 'desk' })

    const attention = await screen.findByRole('group', { name: /ต้องดูตอนนี้ · 2/ })
    expect(within(attention).getByText('ปั๊มน้ำถูกล็อก')).toBeInTheDocument()
    expect(within(attention).getByText('pH สูง')).toBeInTheDocument()
    const openLinks = within(attention).getAllByRole('link', { name: 'เปิดบ่อ' })
    expect(openLinks[0]).toHaveAttribute('href', '/shop/pond/d1')

    // Recent events panel
    const recent = screen.getByRole('group', { name: /เหตุการณ์ล่าสุด/ })
    expect(within(recent).getByText(/บ่อหน้าบ้าน/)).toBeInTheDocument()
    expect(within(recent).getByText(/น้ำเย็น/)).toBeInTheDocument()
    expect(within(recent).getByText(clockText(NOW - 60_000), { exact: false })).toBeInTheDocument()

    // Click รับทราบ on first alert -> calls ackShopAlarm, never ackAlarm, updates panel & bell badge
    const ackButtons = within(attention).getAllByRole('button', { name: 'รับทราบ' })
    await userEvent.click(ackButtons[0])

    await waitFor(() => expect(tb.shopAcked).toHaveLength(1))
    expect(tb.shopAcked[0]).toMatchObject({ alarmId: 'a1', by: { id: 'u2', name: 'สมชาย' } })
    expect(tb.acked).toHaveLength(0)

    await waitFor(() => expect(screen.getByRole('group', { name: /ต้องดูตอนนี้ · 1/ })).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'แจ้งเตือน 1 เรื่องใหม่' })).toBeInTheDocument()

    // Ack remaining alarm -> shows empty state and clears bell badge
    await userEvent.click(within(screen.getByRole('group', { name: /ต้องดูตอนนี้ · 1/ })).getByRole('button', { name: 'รับทราบ' }))
    await waitFor(() => expect(screen.getByRole('group', { name: /ต้องดูตอนนี้ · 0/ })).toBeInTheDocument())
    expect(screen.getByText(phrase('ไม่มีเรื่องค้าง'))).toBeInTheDocument()
    expect(screen.getByText(phrase('ทุกเรื่องมีคนรับทราบแล้ว'))).toBeInTheDocument()
    const topBar = screen.getByRole('banner')
    expect(within(topBar).getByRole('button', { name: 'แจ้งเตือน' })).toBeInTheDocument()
  })

  test('desk ackShopAlert failure shows error toast and keeps alert', async () => {
    const tb = setup()
    tb.ackShopAlarm = async () => { throw new Error('network') }
    renderApp(tb, '/shop', { layout: 'desk' })
    const attention = await screen.findByRole('group', { name: /ต้องดูตอนนี้ · 1/ })
    await userEvent.click(within(attention).getByRole('button', { name: 'รับทราบ' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /ต้องดูตอนนี้ · 1/ })).toBeInTheDocument()
  })

  test('desk RecentEventsPanel shows โหลดเหตุการณ์ไม่สำเร็จ when cleared history fails and active is empty', async () => {
    const tb = setup()
    tb.alarms = {}
    tb.clearedAlarms = async () => { throw new Error('boom') }
    renderApp(tb, '/shop', { layout: 'desk' })
    const recent = await screen.findByRole('group', { name: /เหตุการณ์ล่าสุด/ })
    await waitFor(() => expect(within(recent).getByText(phrase('โหลดเหตุการณ์ไม่สำเร็จ'))).toBeInTheDocument())
  })

  test('phone priority list orders bad, off, warn in ต้องดูก่อน', async () => {
    const tb = setup()
    renderApp(tb, '/shop', { layout: 'phone' })
    const priority = await screen.findByRole('region', { name: 'ต้องดูก่อน' })
    const rows = () => within(priority).getAllByRole('button').filter((b) => b.classList.contains('row'))
    await waitFor(() => expect(rows()).toHaveLength(3))
    const titles = rows().map((b) => b.textContent ?? '')
    expect(titles[0]).toContain('บ่อหน้าบ้าน')
    expect(titles[1]).toContain('บ่อเสีย')
    expect(titles[2]).toContain('บ่อหลังบ้าน')
  })

  test('phone shows priority ต้องดูก่อน, ปกติ collapsed to 5 rows + ดูทุกบ่อ expanding all, search & combined filter no-match', async () => {
    const tb = setupManyNormal()
    const { router } = renderApp(tb, '/shop', { layout: 'phone' })

    expect(await screen.findByRole('heading', { level: 1, name: 'บ่อ' })).toBeInTheDocument()
    expect(screen.queryByRole('grid')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()

    // Priority section + ปกติ collapsed to 5 rows
    expect(await screen.findByRole('heading', { name: 'ต้องดูก่อน' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'ปกติ' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /บ่อหน้าบ้าน/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /บ่อปกติ 5/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /บ่อปกติ 6/ })).toBeNull()

    // Expand all rows
    await userEvent.click(screen.getByRole('button', { name: 'ดูทุกบ่อ' }))
    expect(screen.getByRole('button', { name: /บ่อปกติ 6/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /บ่อปกติ 7/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ดูทุกบ่อ' })).toBeNull()

    // Search filters rows and shows no-match empty state
    const search = screen.getByRole('searchbox', { name: 'ค้นหาบ่อ ลูกค้า หรือชื่อบอร์ด' })
    await userEvent.type(search, 'fishpump-n6')
    expect(screen.getByRole('button', { name: /บ่อปกติ 6/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /บ่อหน้าบ้าน/ })).toBeNull()

    await userEvent.clear(search)
    await userEvent.type(search, 'zzz-none')
    expect(screen.getByText(phrase('ไม่พบบ่อที่ค้นหา'))).toBeInTheDocument()
    expect(screen.getByText(phrase('ลองค้นด้วยชื่อลูกค้า ชื่อบ่อ หรือชื่อบอร์ด'))).toBeInTheDocument()

    // With BOTH query and filter active matching 0 rows, both "ดูทุกบ่อ" and "ล้างคำค้น" are offered
    await userEvent.clear(search)
    await userEvent.type(search, 'บ่อปกติ 6')
    const filters = screen.getByRole('group', { name: 'กรองตามสถานะ' })
    await userEvent.click(within(filters).getByRole('button', { name: /อันตราย 1/ }))
    const emptyStatus = screen.getByRole('status')
    expect(within(emptyStatus).getByText(phrase('ไม่พบบ่อที่ค้นหา'))).toBeInTheDocument()
    expect(within(emptyStatus).getByRole('button', { name: 'ดูทุกบ่อ' })).toBeInTheDocument()
    expect(within(emptyStatus).getByRole('button', { name: 'ล้างคำค้น' })).toBeInTheDocument()

    // Reset filter via "ดูทุกบ่อ" reveals the searched normal pond again
    await userEvent.click(within(emptyStatus).getByRole('button', { name: 'ดูทุกบ่อ' }))
    expect(screen.getByRole('button', { name: /บ่อปกติ 6/ })).toBeInTheDocument()

    // Clear search and tap pond row -> navigates to /shop/pond/d1
    await userEvent.click(screen.getByRole('button', { name: 'ล้างคำค้น' }))
    await userEvent.click(screen.getByRole('button', { name: /บ่อหน้าบ้าน/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/pond/d1'))
  })

  test('phone all-ok message, empty ponds state, load error retry recovery, and offline banner', async () => {
    const allOk = createFakeTb({
      user: OWNER,
      ponds: [{ id: 'd3', name: 'fishpump-cc', label: 'บ่อล็อบบี้' }],
      snapshots: { d3: makeSnapshot({ telemetry: GOOD, client: link('0.4.0'), server: { active: true } }, NOW - 5000) },
    })
    allOk.devices = [dev('d3', 'fishpump-cc', 'โรงแรมริมน้ำ')]
    allOk.firmware = [{ id: 'p1', version: '0.4.0', createdTime: 2 }]
    const rOk = renderApp(allOk, '/shop', { layout: 'phone' })
    expect(await screen.findByText(phrase('ทุกบ่อปกติ ไม่มีบ่อที่ต้องดู'))).toBeInTheDocument()
    expect(screen.queryByText(/บอร์ดรุ่นใหม่/)).toBeNull()
    rOk.unmount()

    // Empty ponds state
    const empty = createFakeTb({ user: OWNER, ponds: [] })
    const rEmpty = renderApp(empty, '/shop', { layout: 'phone' })
    expect(await screen.findByText(phrase('ยังไม่มีบ่อ'))).toBeInTheDocument()
    expect(screen.getByText(phrase('เพิ่มบ่อเพื่อผูกบอร์ดตัวแรก แล้วมอบให้ลูกค้าดูแลเอง'))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'เพิ่มบ่อ' })).toBeInTheDocument()
    rEmpty.unmount()

    // Offline banner
    onlineManager.setOnline(false)
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false })
    try {
      const rOff = renderApp(allOk, '/shop', { layout: 'phone' })
      expect(await screen.findByText(phrase('มือถือไม่มีอินเทอร์เน็ต'))).toBeInTheDocument()
      rOff.unmount()
    } finally {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
      onlineManager.setOnline(true)
    }

    // Load error + retry recovers the pond list
    const bad = createFakeTb({
      user: OWNER,
      ponds: [{ id: 'd3', name: 'fishpump-cc', label: 'บ่อล็อบบี้' }],
      snapshots: { d3: makeSnapshot({ telemetry: GOOD, client: link('0.4.0'), server: { active: true } }, NOW - 5000) },
    })
    bad.devices = [dev('d3', 'fishpump-cc', 'โรงแรมริมน้ำ')]
    const realList = bad.listPonds.bind(bad)
    let fail = true
    bad.listPonds = async (u) => {
      if (fail) throw new Error('down')
      return realList(u)
    }
    renderApp(bad, '/shop', { layout: 'desk' })
    expect(await screen.findByText(phrase('โหลดข้อมูลไม่สำเร็จ'), {}, { timeout: 4000 })).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }))
    expect(await screen.findByText('บ่อล็อบบี้')).toBeInTheDocument()
  })

  test('pending pond snapshots show กำลังอ่านสถานะ and are not counted as ไม่ตอบ or placed in ต้องดูก่อน until settled', async () => {
    const tb = setup()
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const realSnap = tb.snapshot.bind(tb)
    tb.snapshots.d3 = makeSnapshot({ telemetry: GOOD, client: link('0.4.0'), server: { active: false } }, NOW - 7_200_000)
    tb.snapshot = async (id: string) => {
      if (id === 'd3') await gate
      return realSnap(id)
    }
    tb.alarms = {}

    renderApp(tb, '/shop', { layout: 'desk' })
    const grid = await screen.findByRole('grid')
    await waitFor(() => expect(within(grid).getByText('อ่านสถานะไม่ได้')).toBeInTheDocument())
    const d3Row = within(grid).getByText('บ่อล็อบบี้').closest('[role="row"]') as HTMLElement
    expect(d3Row).toHaveTextContent('กำลังอ่านสถานะ')

    // Only d4 (failed) is counted in ไม่ตอบ while d3 is still pending
    const filters = screen.getByRole('group', { name: 'กรองตามสถานะ' })
    expect(within(filters).getByRole('button', { name: /ไม่ตอบ 1/ })).toBeInTheDocument()
    expect(within(grid).getByText('กำลังอ่านสถานะ', { selector: '[role="rowheader"]' })).toBeInTheDocument()

    // Filtering by ไม่ตอบ excludes pending d3 until settled
    await userEvent.click(within(filters).getByRole('button', { name: /ไม่ตอบ 1/ }))
    expect(within(grid).queryByText('บ่อล็อบบี้')).toBeNull()
    expect(within(grid).getByText('บ่อเสีย')).toBeInTheDocument()

    // Release pending snapshot -> d3 settles as offline and updates counts & filter results
    release()
    await waitFor(() => expect(within(filters).getByRole('button', { name: /ไม่ตอบ 2/ })).toBeInTheDocument())
    expect(within(grid).getByText('บ่อล็อบบี้')).toBeInTheDocument()
  })

  test('stale values, missing sensor/fw values, offline ack disable, and /shop/ponds redirect', async () => {
    const tb = setup()
    tb.snapshots.d3 = makeSnapshot({ telemetry: { relay1_on: true }, client: {}, server: { active: false } }, NOW - 7_200_000)

    const { router } = renderApp(tb, '/shop/ponds', { layout: 'desk' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop'))

    const grid = await screen.findByRole('grid')
    const row = (await within(grid).findByText('บ่อล็อบบี้')).closest('[role="row"]') as HTMLElement
    expect(row).toHaveTextContent('2 ชม. ที่แล้ว')
    expect(row).toHaveTextContent('ยังไม่ได้ค่าจากบอร์ด')
    expect(row).toHaveTextContent('–')
    expect(row.textContent).not.toContain('—')

    const ackBtn = await screen.findByRole('button', { name: 'รับทราบ' })
    expect(ackBtn).toBeEnabled()
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false })
    await waitFor(() => window.dispatchEvent(new Event('offline')))
    try {
      await waitFor(() => expect(screen.getByRole('button', { name: 'รับทราบ' })).toBeDisabled())
    } finally {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
      window.dispatchEvent(new Event('online'))
    }
  })

  test('phone pond row shows ยังไม่ได้ค่าจากบอร์ด only once when both temp and pH are missing, and stacks SectionHeader note under title when action is present', async () => {
    const tb = createFakeTb({
      user: OWNER,
      ponds: [{ id: 'd1', name: 'fishpump-01', label: 'ทดสอบ1' }],
      snapshots: {
        d1: makeSnapshot({ telemetry: { relay1_on: false }, client: {}, server: { active: false } }, NOW - 7_200_000),
      },
    })
    tb.devices = [dev('d1', 'fishpump-01', 'ลูกค้าทดสอบ')]
    tb.firmware = [{ id: 'p1', version: '0.4.0', createdTime: 2 }]

    renderApp(tb, '/shop', { layout: 'phone' })

    const priority = await screen.findByRole('region', { name: 'ต้องดูก่อน' })
    const row = await within(priority).findByRole('button', { name: /ทดสอบ1/ })
    const occurrences = row.textContent?.match(/ยังไม่ได้ค่าจากบอร์ด/g) ?? []
    expect(occurrences).toHaveLength(1)
    expect(row.querySelector('.shop-pond-vals')).toBeNull()

    const sh = priority.querySelector('.sh')
    expect(sh).toHaveClass('has-act')
    expect(sh?.querySelector('.shn')).toHaveTextContent('1 บ่อ · เรียงจากอันตรายที่สุด')
    expect(within(priority).getByRole('button', { name: 'เพิ่มบ่อ' })).toBeInTheDocument()
  })

  test('ShopPondsScreen has no axe violations across phone, narrow, and desk layouts', async () => {
    for (const layout of ['phone', 'narrow', 'desk'] as const) {
      const r = renderApp(setup(), '/shop', { layout })
      await screen.findByRole('group', { name: 'กรองตามสถานะ' })
      await waitFor(() => expect(screen.getAllByText(/บ่อหน้าบ้าน/).length).toBeGreaterThan(0))
      expect(await axe(r.container)).toHaveNoViolations()
      r.unmount()
    }
  })
})
