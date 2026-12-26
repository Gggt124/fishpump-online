import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CUSTOMER, createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
import { renderApp } from '@/test/renderApp'

const NOW = Date.now()
const FAMILY = { ...CUSTOMER, id: 'u4', fishpumpRole: 'family' as const }

function snap(over: Record<string, unknown> = {}) {
  return makeSnapshot(
    {
      telemetry: {
        pt100_temp_c: 26.4,
        water_ph: 7.6,
        relay1_on: true,
        pump_phase: 'ON',
        cooling_sensor_state: 'ok',
        cooling_duty_pct: 40,
        wash_running: false,
        ...over,
      },
      client: {
        tb_link: { device_name: 'fishpump-01', fw_version: '0.3.0' },
        cfg_cooling: { points: [{ temp_c: 26, output_mv: 0 }, { temp_c: 28, output_mv: 10000 }], min_off_sec: 180, mode: 'auto' },
        cfg_pump: { wash_on_sec: 30, wash_off_sec: 3600 },
      },
      server: { active: true },
    },
    NOW - 5_000,
  )
}

function setupShop() {
  const tb = createFakeTb({
    user: OWNER,
    ponds: [{ id: 'd1', name: 'fishpump-01', label: 'บ่อหน้าบ้าน' }],
    snapshots: { d1: snap() },
    alarms: {
      d1: [
        {
          id: 'a1',
          type: 'rule_1',
          severity: 'CRITICAL',
          acknowledged: false,
          startTs: NOW - 120_000,
          name: 'น้ำร้อนเกิน',
          ruleId: 1,
          deviceId: 'd1',
          signal: 'pt100_temp_c',
          value: 31.5,
          status: 'ACTIVE',
          clearTs: null,
          shopAck: null,
        },
        {
          id: 'a2',
          type: 'rule_2',
          severity: 'MAJOR',
          acknowledged: false,
          startTs: NOW - 60_000,
          name: 'ค่า pH สูง',
          ruleId: 2,
          deviceId: 'd1',
          signal: 'water_ph',
          value: 8.8,
          status: 'ACTIVE',
          clearTs: null,
          shopAck: { by: 'u3', name: 'ช่างเอก', at: NOW - 30_000 },
        },
      ],
    },
  })
  tb.shopProfileValue = { name: 'ร้านปลาสวย', phone: '081-111-2222', server: 'fish.local' }
  tb.customers = [{ id: 'c1', title: 'คุณสมชาย', phone: '0890001111', email: 'c1@example.com' }]
  tb.devices = [{ id: 'd1', name: 'fishpump-01', label: 'บ่อหน้าบ้าน', customerId: 'c1', customerTitle: 'คุณสมชาย', firmwareId: null, createdTime: 1 }]
  tb.firmware = [{ id: 'fw1', version: '0.4.0', createdTime: 2 }]
  return tb
}

describe('ShopF shell and chrome', () => {
  test('owner renders SHOP_TABS, งานของร้าน section, Ctrl+K search, and un-shopAck bell popover (store box archived)', async () => {
    const tb = setupShop()
    renderApp(tb, '/shop/alerts', { layout: 'desk' })

    const nav = await screen.findByRole('navigation', { name: 'เมนู' })
    for (const label of ['บ่อ', 'ลูกค้า', 'แจ้งเตือน', 'ตั้งค่า']) {
      expect(within(nav).getByRole('button', { name: new RegExp(`^${label}`) })).toBeInTheDocument()
    }
    expect(within(nav).getByText('งานของร้าน')).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: /อัปเดตบอร์ด/ })).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: 'เพิ่มบ่อ' })).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: 'การแจ้งเตือนของฉัน' })).toBeInTheDocument()

    // Store summary box in the sidebar is archived; footer keeps the shop name
    expect(within(nav).queryByText('ร้านปลาสวย')).toBeNull()
    expect(screen.queryByText('1 บ่อ · 1 ราย')).toBeNull()
    expect(await screen.findByText(/เจ้าของธุรกิจ · ร้านปลาสวย/)).toBeInTheDocument()

    // Outdated board badge (0.3.0 < 0.4.0)
    await waitFor(() => expect(within(nav).getByRole('button', { name: /อัปเดตบอร์ด/ })).toHaveTextContent('1'))

    // Bell counts only un-shopAck alarms (a1, not a2)
    const bell = await screen.findByRole('button', { name: 'แจ้งเตือน 1 เรื่องใหม่' })
    await userEvent.click(bell)
    const popover = await screen.findByRole('dialog', { name: 'ยังไม่มีใครรับทราบ' })
    expect(within(popover).getByText(/น้ำร้อนเกิน/)).toBeInTheDocument()
    expect(within(popover).queryByText(/ค่า pH สูง/)).toBeNull()

    // Close popover before search
    await userEvent.keyboard('{Escape}')
    const search = screen.getByRole('searchbox', { name: 'ค้นหา' })
    await userEvent.type(search, 'คุณสมชาย')
    const results = await screen.findByRole('list', { name: 'ผลค้นหา' })
    expect(within(results).getByText('คุณสมชาย')).toBeInTheDocument()
  })

  test('customer or family visiting /shop/* is redirected to /pond', async () => {
    for (const user of [CUSTOMER, FAMILY]) {
      const tb = createFakeTb({ user, snapshots: { d1: snap() } })
      const { router, unmount } = renderApp(tb, '/shop/alerts')
      await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/pond/))
      unmount()
    }
  })
})

describe('read-only customer preview (/pond/:id?preview=1)', () => {
  test('staff on /pond/d1?preview=1 sees read-only banner + link back to /shop/pond/d1, keeps SHOP_TABS, and disables pump switch', async () => {
    const tb = createFakeTb({ user: OWNER, snapshots: { d1: snap() } })
    const { router } = renderApp(tb, '/pond/d1?preview=1', { layout: 'phone' })

    expect(await screen.findByText(/กำลังดูหน้าบ่อแบบที่ลูกค้าเห็น/)).toBeInTheDocument()
    const backBtn = screen.getByRole('button', { name: /กลับหน้าบ่อร้าน/ })
    expect(backBtn).toBeInTheDocument()

    // Keeps SHOP_TABS
    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    expect(within(nav).getAllByRole('button').map((b) => b.textContent)).toEqual(['บ่อ', 'ลูกค้า', 'แจ้งเตือน', 'ตั้งค่า'])
    expect(within(nav).getByRole('button', { name: 'บ่อ' })).toHaveAttribute('aria-current', 'page')

    // Pump button disabled
    const pumpBtn = screen.getByRole('button', { name: /^ปั๊มน้ำ (ทำงานอยู่|หยุดอยู่|สั่งไม่ได้|ถูกล็อก)|กำลังส่งคำสั่งปั๊มน้ำ/ })
    expect(pumpBtn).toBeDisabled()
    await userEvent.click(pumpBtn)
    expect(tb.rpcCalls).toHaveLength(0)

    await userEvent.click(backBtn)
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/pond/d1'))
  })

  test('staff on /pond/d1/{pump,cooling,wash}?preview=1 sees command controls disabled', async () => {
    const tb = createFakeTb({ user: OWNER, snapshots: { d1: snap() } })

    const pump = renderApp(tb, '/pond/d1/pump?preview=1', { layout: 'phone' })
    expect(await screen.findByRole('button', { name: 'หยุดปั๊มน้ำ' })).toBeDisabled()
    pump.unmount()

    const cooling = renderApp(tb, '/pond/d1/cooling?preview=1', { layout: 'phone' })
    const group = await screen.findByRole('radiogroup', { name: 'โหมดชิลเลอร์' })
    for (const radio of within(group).getAllByRole('radio')) {
      expect(radio).toBeDisabled()
    }
    cooling.unmount()

    const wash = renderApp(tb, '/pond/d1/wash?preview=1', { layout: 'phone' })
    expect(await screen.findByRole('button', { name: 'เริ่มรอบล้างกรอง' })).toBeDisabled()
    wash.unmount()
  })

  test('customer on /pond/d1?preview=1 does NOT get read-only preview banner or disabled controls', async () => {
    const tb = createFakeTb({ user: CUSTOMER, snapshots: { d1: snap() } })
    renderApp(tb, '/pond/d1?preview=1', { layout: 'phone' })

    const pumpBtn = await screen.findByRole('button', { name: /^ปั๊มน้ำ (ทำงานอยู่|หยุดอยู่|สั่งไม่ได้|ถูกล็อก)|กำลังส่งคำสั่งปั๊มน้ำ/ })
    expect(pumpBtn).not.toBeDisabled()
    expect(screen.queryByText(/กำลังดูหน้าบ่อแบบที่ลูกค้าเห็น/)).toBeNull()
  })

  test('staff on /pond/d1?preview=1 desk uses shop chrome (never customer sidebar footer) and keeps preview on pond switch', async () => {
    const tb = createFakeTb({
      user: OWNER,
      ponds: [
        { id: 'd1', name: 'fishpump-01', label: 'บ่อหนึ่ง' },
        { id: 'd2', name: 'fishpump-02', label: 'บ่อสอง' },
      ],
      snapshots: {
        d1: snap(),
        d2: makeSnapshot({ telemetry: { pt100_temp_c: 26.4, water_ph: 7.6, dry_run_state: 'locked', dry_run_trips: 3, relay1_on: false }, server: { active: true } }, NOW - 5_000),
      },
    })
    tb.shopProfileValue = { name: 'ร้านปลาสวย', phone: '081-111-2222', server: 'fish.local' }
    const { router } = renderApp(tb, '/pond/d1?preview=1', { layout: 'desk' })

    expect(await screen.findByText(/กำลังดูหน้าบ่อแบบที่ลูกค้าเห็น/)).toBeInTheDocument()
    expect(screen.queryByText(/ลูกค้า ·/)).toBeNull()
    expect(await screen.findByText(/เจ้าของธุรกิจ · ร้านปลาสวย/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ติดต่อ' })).toBeDisabled()
    expect(screen.queryByRole('link', { name: /เปิดแบบเต็ม/ })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'ดู' }))
    await waitFor(() => expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/pond/d2?preview=1'))
    expect(await screen.findByText(/กำลังดูหน้าบ่อแบบที่ลูกค้าเห็น/)).toBeInTheDocument()
  })
})
