import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { clockText } from '@/domain/format'
import type { TbAlarm } from '@/tb/client'
import { createFakeNotify, defaultNotifyMe } from '@/test/fakeNotify'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const NOW = new Date(2026, 11, 15, 10, 30, 0).getTime()

function snap(over: Record<string, unknown> = {}) {
  return makeSnapshot(
    {
      telemetry: { pt100_temp_c: 26.4, water_ph: 7.5, relay1_on: true, pump_phase: 'ON', ...over },
      client: { tb_link: { device_name: 'fp-1', fw_version: '0.4.0' } },
      server: { active: true },
    },
    NOW - 5_000,
  )
}

function alarm(over: Partial<TbAlarm> = {}): TbAlarm {
  return {
    id: 'a1',
    type: 'rule_1',
    severity: 'CRITICAL',
    acknowledged: false,
    startTs: NOW - 30 * 60_000,
    name: 'น้ำร้อนเกิน',
    ruleId: 1,
    deviceId: 'd1',
    signal: 'pt100_temp_c',
    value: 31.4,
    status: 'ACTIVE',
    clearTs: null,
    shopAck: null,
    ...over,
  }
}

function setupShop(opts: {
  alarms?: Record<string, TbAlarm[]>
  cleared?: Record<string, TbAlarm[]>
  phone?: string | null
  user?: typeof OWNER
} = {}): FakeTb {
  const tb = createFakeTb({
    user: opts.user ?? OWNER,
    ponds: [
      { id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' },
      { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' },
    ],
    snapshots: {
      d1: snap({ pt100_temp_c: 31.4 }),
      d2: snap(),
    },
    alarms: opts.alarms ?? {
      d1: [
        alarm({ id: 'a1', deviceId: 'd1', acknowledged: true, shopAck: null }),
        alarm({
          id: 'a2',
          type: 'rule_2',
          severity: 'MAJOR',
          acknowledged: false,
          name: 'ค่า pH สูง',
          ruleId: 2,
          deviceId: 'd2',
          signal: 'water_ph',
          value: 8.6,
          startTs: NOW - 15 * 60_000,
          shopAck: { by: 'u-owner', name: 'เจ้าของร้าน', at: NOW - 5 * 60_000 },
        }),
      ],
    },
  })
  tb.customers = [
    { id: 'c1', title: 'คุณสมชาย', phone: opts.phone === undefined ? '081-234-5678' : opts.phone, email: 'c1@example.com' },
    { id: 'c2', title: 'โรงแรมริมน้ำ', phone: null, email: 'c2@example.com' },
  ]
  tb.devices = [
    { id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน', customerId: 'c1', customerTitle: 'คุณสมชาย', firmwareId: null, createdTime: 1 },
    { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน', customerId: 'c2', customerTitle: 'โรงแรมริมน้ำ', firmwareId: null, createdTime: 2 },
  ]
  tb.shopProfileValue = { name: 'ร้านปลาสวย', phone: '02-000-0000', server: 'fish.local' }
  if (opts.cleared) tb.clearedAlarmList = opts.cleared
  return tb
}

describe('ShopAlertsScreen & ShopAlertDetailPanel', () => {
  test('groups un-shopAck alarms under ยังไม่มีใครรับทราบ · n even when customer already acknowledged', async () => {
    const tb = setupShop({
      cleared: {
        d1: [
          alarm({
            id: 'clr-1',
            status: 'CLEARED',
            acknowledged: true,
            name: 'ไฟตกชั่วคราว',
            signal: null,
            value: null,
            startTs: NOW - 2 * 3_600_000,
            clearTs: NOW - 3_600_000,
            shopAck: null,
          }),
        ],
      },
    })

    // Phone layout
    const phone = renderApp(tb, '/shop/alerts', { layout: 'phone' })
    const unackedSec = await screen.findByRole('region', { name: /ยังไม่มีใครรับทราบ/ })
    expect(within(unackedSec).getByRole('heading', { name: 'ยังไม่มีใครรับทราบ · 1' })).toBeInTheDocument()
    expect(within(unackedSec).getByText('น้ำร้อนเกิน')).toBeInTheDocument()
    expect(within(unackedSec).queryByText('ค่า pH สูง')).toBeNull()

    const ackedSec = screen.getByRole('region', { name: 'รับทราบแล้ว' })
    expect(within(ackedSec).getByText('ค่า pH สูง')).toBeInTheDocument()
    expect(await within(ackedSec).findByText('ไฟตกชั่วคราว')).toBeInTheDocument()
    expect(screen.getByText('ทุกบ่อของร้านในรายการเดียว · เก็บย้อนหลัง 90 วัน')).toBeInTheDocument()
    phone.unmount()

    // Desk layout
    renderApp(tb, '/shop/alerts', { layout: 'desk' })
    const grid = await screen.findByRole('grid', { name: 'เรื่องแจ้ง' })
    expect(within(grid).getByText(/ยังไม่มีใครรับทราบ · 1/)).toBeInTheDocument()
    expect(within(grid).getByText('รับทราบแล้ว')).toBeInTheDocument()
  })

  test('pressing รับทราบ in detail panel calls ackShopAlarm (details.shop_ack), never ackAlarm or alarms.ack RPC, and updates counts', async () => {
    const tb = setupShop()
    const { router } = renderApp(tb, '/shop/alerts/a1', { layout: 'phone' })

    expect(await screen.findByRole('heading', { name: 'เกิดอะไรขึ้น' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'บอร์ดทำอะไรไปแล้ว' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'ร้านควรทำอะไรต่อ' })).toBeInTheDocument()

    // Customer tel: link present when phone exists
    expect(screen.getByRole('link', { name: 'โทรหาลูกค้า' })).toHaveAttribute('href', 'tel:0812345678')

    // Ack button triggers shop_ack only
    await userEvent.click(screen.getByRole('button', { name: 'รับทราบ' }))
    await waitFor(() => expect(tb.shopAcked).toHaveLength(1))
    expect(tb.shopAcked[0]).toMatchObject({
      alarmId: 'a1',
      by: { id: 'u2', name: 'สมชาย' },
    })
    expect(tb.acked).toEqual([])
    expect(tb.rpcCalls).toEqual([])

    expect(await screen.findByText(phrase('ร้านรับทราบแล้ว ลูกค้ายังเห็นเรื่องนี้เป็นเรื่องใหม่จนกว่าจะกดเอง'))).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`รับทราบโดย สมชาย · ${clockText(tb.shopAcked[0].at)}`))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'รับทราบ' })).toBeNull()

    // Open pond button navigates to /shop/pond/:deviceId
    await userEvent.click(screen.getByRole('button', { name: /เปิดหน้าบ่อนี้/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/pond/d1'))
  })

  test('desk inspector & narrow drawer open detail without nested AppShell, and shop_ack decrements nav/bell counts', async () => {
    const tb = setupShop()
    const desk = renderApp(tb, '/shop/alerts', { layout: 'desk' })

    const insp = await screen.findByRole('complementary', { name: 'น้ำร้อนเกิน' })
    expect(within(insp).getByRole('heading', { name: 'เกิดอะไรขึ้น' })).toBeInTheDocument()
    expect(desk.container.querySelectorAll('.insp .tbar')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'แจ้งเตือน 1 เรื่องใหม่' })).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    expect(within(nav).getByRole('button', { name: /^แจ้งเตือน\s*1$/ })).toBeInTheDocument()

    await userEvent.click(within(insp).getByRole('button', { name: 'รับทราบ' }))
    await waitFor(() => expect(tb.shopAcked).toHaveLength(1))
    await waitFor(() => expect(within(nav).getByRole('button', { name: 'แจ้งเตือน' })).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'แจ้งเตือน 1 เรื่องใหม่' })).toBeNull()
    expect(await within(insp).findByText(phrase('ร้านรับทราบแล้ว ลูกค้ายังเห็นเรื่องนี้เป็นเรื่องใหม่จนกว่าจะกดเอง'))).toBeInTheDocument()
    desk.unmount()

    // Narrow drawer + no phone omits tel: link
    const tbNoPhone = setupShop({
      alarms: {
        d2: [alarm({ id: 'a-nophone', deviceId: 'd2', name: 'เซนเซอร์หลุด', acknowledged: false, shopAck: null })],
      },
    })
    const narrow = renderApp(tbNoPhone, '/shop/alerts', { layout: 'narrow' })
    const grid = await screen.findByRole('grid', { name: 'เรื่องแจ้ง' })
    await userEvent.click(within(grid).getByText('เซนเซอร์หลุด'))

    const drawer = await screen.findByRole('dialog', { name: 'เซนเซอร์หลุด' })
    expect(within(drawer).getByRole('heading', { name: 'เกิดอะไรขึ้น' })).toBeInTheDocument()
    expect(within(drawer).queryByRole('link', { name: 'โทรหาลูกค้า' })).toBeNull()
    expect(narrow.container.querySelectorAll('.drw .tbar')).toHaveLength(0)
  })

  test('ตั้งค่าแจ้งของฉัน tab supports global defaults, rule owners, per-pond override Sheet, and Telegram linking', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    try {
      const tb = setupShop()
      const notify = createFakeNotify({
        state: defaultNotifyMe({
          email: 'tech@shop.test',
        }),
      })
      const { router } = renderApp(tb, '/shop/alerts', { layout: 'desk', notify })

      await screen.findByRole('complementary', { name: 'น้ำร้อนเกิน' })
      const nav = await screen.findByRole('navigation', { name: 'เมนู' })
      await userEvent.click(within(nav).getByRole('button', { name: 'การแจ้งเตือนของฉัน' }))
      await waitFor(() => expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/shop/alerts?tab=channels'))

      expect(await screen.findByText('ยังไม่ได้เชื่อม Telegram')).toBeInTheDocument()
      expect(screen.getByText('tech@shop.test')).toBeInTheDocument()
      expect(screen.getByText('แต่ละคนตั้งของตัวเอง')).toBeInTheDocument()
      expect(screen.getByRole('complementary', { name: 'ตัวอย่างข้อความ Telegram' })).toBeInTheDocument()

      // Non-overridden pond badges reflect defaultPondEnabled
      expect(screen.getAllByText('ใช้ค่าเริ่มต้น')).toHaveLength(2)

      // Turn defaultPondEnabled OFF -> confirm Dialog -> badges become ใช้ค่าเริ่มต้น (ปิดอยู่)
      await userEvent.click(screen.getByRole('switch', { name: 'เปิดรับบ่อที่ใช้ค่าเริ่มต้น' }))
      const pondDefDlg = await screen.findByRole('dialog', { name: 'ปิดรับบ่อที่ใช้ค่าเริ่มต้นทั้งหมดไหม?' })
      await userEvent.click(within(pondDefDlg).getByRole('button', { name: 'ปิดรับ' }))
      await waitFor(() => expect(notify.savedPrefs[0]).toEqual({ defaultPondEnabled: false }))
      expect(await screen.findAllByText('ใช้ค่าเริ่มต้น (ปิดอยู่)')).toHaveLength(2)

      // Rule owner toggle: system requires confirmation on OFF
      await userEvent.click(screen.getByRole('switch', { name: 'กลุ่มกฎระบบ' }))
      const sysDlg = await screen.findByRole('dialog', { name: 'ปิดรับแจ้งเตือนกลุ่มกฎระบบไหม?' })
      await userEvent.click(within(sysDlg).getByRole('button', { name: 'ปิดรับ' }))
      await waitFor(() => expect(notify.savedPrefs[1]).toEqual({ ruleOwners: { system: false } }))

      // Open per-pond override Sheet for บ่อหน้าบ้าน
      await userEvent.click(screen.getByRole('button', { name: /บ่อหน้าบ้าน/ }))
      const sheet = await screen.findByRole('dialog', { name: /ตั้งค่าแจ้งเตือน · บ่อหน้าบ้าน/ })
      await userEvent.click(within(sheet).getByRole('radio', { name: 'กำหนดเองเฉพาะบ่อ' }))

      // Pre-filled from global: enabled=false, system=false
      expect(within(sheet).getByRole('switch', { name: 'เปิดรับแจ้งเตือนบ่อนี้' })).toHaveAttribute('aria-checked', 'false')

      // Enable warning while global Email warning=false -> shows info Note inside Sheet
      await userEvent.click(within(sheet).getByRole('switch', { name: 'ระดับเตือนของบ่อนี้' }))
      expect(await within(sheet).findByText(/ยังไม่มีช่องทางหลักที่เปิดระดับเตือน/)).toBeInTheDocument()

      // Save with enabled=false / system=false opens confirmation Dialog
      await userEvent.click(within(sheet).getByRole('button', { name: 'บันทึก' }))
      const saveDlg = await screen.findByRole('dialog', { name: 'บันทึกการปิดแจ้งเตือนสำคัญของบ่อนี้ไหม?' })
      await userEvent.click(within(saveDlg).getByRole('button', { name: 'บันทึก' }))
      await waitFor(() => expect(notify.savePondPrefCalls).toHaveLength(1))
      expect(notify.savePondPrefCalls[0].deviceId).toBe('d1')
      expect(notify.savePondPrefCalls[0].body.levels.warning).toBe(true)

      // Reset pond back to shop defaults
      await userEvent.click(screen.getByRole('button', { name: /บ่อหน้าบ้าน/ }))
      const sheet2 = await screen.findByRole('dialog', { name: /ตั้งค่าแจ้งเตือน · บ่อหน้าบ้าน/ })
      await userEvent.click(within(sheet2).getByRole('button', { name: 'กลับไปใช้ค่าเริ่มต้น' }))
      await waitFor(() => expect(notify.resetPondPrefCalls).toEqual(['d1']))

      // Link Telegram flow on dedicated /shop/alerts/telegram route
      await userEvent.click(screen.getByRole('button', { name: 'เชื่อม Telegram' }))
      await waitFor(() => expect(router.state.location.pathname).toBe('/shop/alerts/telegram'))
      expect(await screen.findByRole('heading', { name: 'รับแจ้งเตือนทาง Telegram' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'เปิด Telegram' }))
      await waitFor(() => expect(notify.linkCalls).toBe(1))
      expect(openSpy).toHaveBeenCalledWith('https://t.me/fishpump_bot?start=mock-token', '_blank', 'noopener,noreferrer')
      expect(await screen.findByText(phrase('รอคุณกด Start ใน Telegram…'))).toBeInTheDocument()

      notify.state = { ...notify.state, telegram: { state: 'linked', username: 'tech_ek' } }
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3100)
      })

      expect(await screen.findByText('เชื่อมแล้ว')).toBeInTheDocument()
      expect(screen.getByText(/@tech_ek/)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'เสร็จ' }))
      await waitFor(() => expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/shop/alerts?tab=channels'))

      expect(await screen.findByText('เชื่อมแล้ว (@tech_ek)')).toBeInTheDocument()
    } finally {
      openSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  test('degrades gracefully when fp-notify is unavailable without breaking the alert feed', async () => {
    const tb = setupShop()
    const down = createFakeNotify({ unavailable: true })
    renderApp(tb, '/shop/alerts?tab=channels', { layout: 'phone', notify: down })

    expect(await screen.findByText(phrase('ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง'))).toBeInTheDocument()

    // Switching back to feed works cleanly
    await userEvent.click(screen.getByRole('tab', { name: /เรื่องแจ้ง/ }))
    expect(await screen.findByText('น้ำร้อนเกิน')).toBeInTheDocument()
  })

  test('passes vitest-axe across phone, narrow, and desk layouts', async () => {
    const tb = setupShop()
    const notify = createFakeNotify()

    const phoneFeed = renderApp(tb, '/shop/alerts', { layout: 'phone', notify })
    await screen.findByRole('heading', { name: 'ยังไม่มีใครรับทราบ · 1' })
    expect(await axe(phoneFeed.container)).toHaveNoViolations()
    phoneFeed.unmount()

    const phoneDetail = renderApp(tb, '/shop/alerts/a1', { layout: 'phone', notify })
    await screen.findByRole('heading', { name: 'เกิดอะไรขึ้น' })
    expect(await axe(phoneDetail.container)).toHaveNoViolations()
    phoneDetail.unmount()

    const narrowFeed = renderApp(tb, '/shop/alerts', { layout: 'narrow', notify })
    await screen.findByRole('grid', { name: 'เรื่องแจ้ง' })
    expect(await axe(narrowFeed.container)).toHaveNoViolations()
    narrowFeed.unmount()

    const deskFeed = renderApp(tb, '/shop/alerts', { layout: 'desk', notify })
    await screen.findByRole('complementary', { name: 'น้ำร้อนเกิน' })
    expect(await axe(deskFeed.container)).toHaveNoViolations()
    deskFeed.unmount()

    const deskChannels = renderApp(tb, '/shop/alerts?tab=channels', { layout: 'desk', notify })
    await screen.findByRole('complementary', { name: 'ตัวอย่างข้อความ Telegram' })
    expect(await axe(deskChannels.container)).toHaveNoViolations()
  })

  test('shows error on ackShopAlarm failure and handles cleared or unknown detail cleanly', async () => {
    const tb = setupShop({
      cleared: {
        d1: [alarm({ id: 'gone', status: 'CLEARED', acknowledged: true, startTs: NOW - 3_600_000, clearTs: NOW - 1_800_000 })],
      },
    })
    tb.ackShopAlarm = async () => {
      throw new Error('network')
    }
    const failView = renderApp(tb, '/shop/alerts/a1', { layout: 'phone' })
    await userEvent.click(await screen.findByRole('button', { name: 'รับทราบ' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'รับทราบ' })).toBeEnabled()
    failView.unmount()

    const clearedView = renderApp(tb, '/shop/alerts/gone', { layout: 'phone' })
    expect(await screen.findByRole('heading', { name: 'เรื่องนี้กลับมาปกติแล้ว' })).toBeInTheDocument()
    clearedView.unmount()

    renderApp(tb, '/shop/alerts/missing', { layout: 'phone' })
    expect(await screen.findByRole('heading', { name: 'ไม่พบเรื่องนี้ในรายการที่ยังค้าง' })).toBeInTheDocument()
  })

  test('clears ackShopAlarm failure error when switching to another alarm in desktop inspector', async () => {
    const tb = setupShop({
      alarms: {
        d1: [alarm({ id: 'a1', deviceId: 'd1', name: 'น้ำร้อนเกิน', shopAck: null })],
        d2: [alarm({ id: 'a2', deviceId: 'd2', name: 'ค่า pH สูง', severity: 'MAJOR', signal: 'water_ph', value: 8.6, startTs: NOW - 10 * 60_000, shopAck: null })],
      },
    })
    tb.ackShopAlarm = async () => {
      throw new Error('network')
    }

    renderApp(tb, '/shop/alerts', { layout: 'desk' })
    const grid = await screen.findByRole('grid', { name: 'เรื่องแจ้ง' })
    const insp1 = await screen.findByRole('complementary', { name: 'น้ำร้อนเกิน' })

    await userEvent.click(within(insp1).getByRole('button', { name: 'รับทราบ' }))
    expect(await within(insp1).findByRole('alert')).toBeInTheDocument()

    await userEvent.click(within(grid).getByText('ค่า pH สูง'))
    const insp2 = await screen.findByRole('complementary', { name: 'ค่า pH สูง' })
    expect(within(insp2).queryByRole('alert')).toBeNull()
  })
})
