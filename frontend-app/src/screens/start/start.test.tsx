import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { axe } from 'vitest-axe'
import { createFakeNotify } from '@/test/fakeNotify'
import { createFakeTb, CUSTOMER, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { okSnapshot } from '@/test/snapshots'

function newCustomerTb(extra: Partial<Parameters<typeof createFakeTb>[0]> = {}) {
  const tb = createFakeTb({
    snapshots: { d1: okSnapshot(Date.now()) },
    ...extra,
  })
  tb.settings = {}
  return tb
}

describe('Customer onboarding gate & /start wizard', () => {
  test('new customer visiting / waits for userSettings then redirects to /start; onboarded customer & owner bypass /start; archived family follows onboarding & technician is blocked', async () => {
    const tb = newCustomerTb()
    let resolveSettings: ((v: Record<string, unknown>) => void) | undefined
    tb.userSettings = () => new Promise((r) => (resolveSettings = r))

    const r1 = renderApp(tb, '/')
    expect(r1.router.state.location.pathname).toBe('/')
    await waitFor(() => expect(resolveSettings).toBeDefined())
    await act(async () => resolveSettings!({}))
    await waitFor(() => expect(r1.router.state.location.pathname).toBe('/start'))
    r1.unmount()

    const onboardedTb = createFakeTb({ snapshots: { d1: okSnapshot(Date.now()) } })
    const r2 = renderApp(onboardedTb, '/')
    await waitFor(() => expect(r2.router.state.location.pathname).toBe('/pond/d1'))
    r2.unmount()

    const famTb = newCustomerTb({ user: { ...CUSTOMER, fishpumpRole: 'family' } })
    const r3 = renderApp(famTb, '/')
    await waitFor(() => expect(r3.router.state.location.pathname).toBe('/start'))
    r3.unmount()

    const ownerTb = newCustomerTb({ user: OWNER })
    const r4 = renderApp(ownerTb, '/')
    await waitFor(() => expect(r4.router.state.location.pathname).toBe('/shop'))
    r4.unmount()

    const techTb = newCustomerTb({ user: { ...OWNER, fishpumpRole: 'technician' } })
    const r5 = renderApp(techTb, '/')
    expect(await screen.findByText('บัญชีช่างถูกปิดใช้งานชั่วคราว')).toBeInTheDocument()
    expect(r5.router.state.location.pathname).toBe('/')
    r5.unmount()
  })

  test('step 1 links Telegram with 3s polling, step 2 tests message & shows troubleshooting hint, step 3 (พร้อมแล้ว) saves onboarded_at without safe range step', async () => {
    const tb = newCustomerTb()
    const notify = createFakeNotify({ testResult: { ok: true } })
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    try {
      const { router } = renderApp(tb, '/start', { layout: 'phone', notify })

      expect(await screen.findByRole('heading', { level: 1, name: 'เริ่มใช้งาน' })).toBeInTheDocument()
      expect(screen.queryByRole('navigation')).toBeNull()
      expect(await screen.findByRole('heading', { level: 2, name: 'รับแจ้งเตือนทาง Telegram' })).toBeInTheDocument()
      expect(screen.getByText('ขั้นที่ 1 จาก 2')).toBeInTheDocument()
      expect(screen.getByText('เรื่องอันตรายของบ่อจะเด้งถึงมือถือทันที แม้ไม่ได้เปิดแอป')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'เชื่อม Telegram' }))
      expect(notify.linkCalls).toBe(1)
      expect(await screen.findByText(phrase('รอคุณกด Start ใน Telegram…'))).toBeInTheDocument()

      act(() => {
        notify.state = { ...notify.state, telegram: { state: 'linked', username: 'somchai_koi' } }
      })
      await waitFor(() => expect(screen.getByText(phrase('เชื่อมแล้ว · ส่งเข้า @somchai_koi'))).toBeInTheDocument(), { timeout: 6_000 })
      await userEvent.click(screen.getByRole('button', { name: 'ต่อไป' }))

      expect(await screen.findByRole('heading', { level: 2, name: 'ลองส่งข้อความทดสอบ' })).toBeInTheDocument()
      expect(screen.getByText('ขั้นที่ 2 จาก 2')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'ส่งข้อความทดสอบ' }))
      expect(notify.testCalls).toBe(1)
      expect(await screen.findByText('ได้รับข้อความแล้วไหม?')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'ยังไม่ได้รับ' }))
      expect(await screen.findByText(phrase('เปิดแชตกับบอทแจ้งเตือน แล้วกด Start อีกรอบ หรือเช็กว่าไม่ได้ปิดเสียงแชต'))).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'ได้รับแล้ว' }))
      expect(await screen.findByRole('heading', { level: 2, name: 'พร้อมแล้ว' })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'ดูช่วงปกติของน้ำ' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'แก้ช่วง' })).toBeNull()
      expect(screen.queryByText(/ช่วงปกติของน้ำ/)).toBeNull()

      await userEvent.click(screen.getByRole('button', { name: 'ไปหน้าบ่อ' }))
      await waitFor(() => expect(router.state.location.pathname).toBe('/pond/d1'))
      expect(tb.savedSettings.some((p) => typeof (p.fishpump as { onboarded_at?: number })?.onboarded_at === 'number')).toBe(true)
    } finally {
      openSpy.mockRestore()
    }
  })

  test('skipping Telegram in step 1 jumps straight to พร้อมแล้ว with updated warning copy', async () => {
    const tb = newCustomerTb()
    const notify = createFakeNotify()
    renderApp(tb, '/start', { layout: 'phone', notify })

    await userEvent.click(await screen.findByRole('button', { name: 'ข้ามไปก่อน' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'พร้อมแล้ว' })).toBeInTheDocument()
    expect(screen.getByText(phrase('ยังไม่ได้เชื่อม Telegram — เรื่องสำคัญจะส่งตามช่องทางอื่นที่เปิดไว้ (เช่น Email) เชื่อมภายหลังได้ในตั้งค่า'))).toBeInTheDocument()
  })

  test('skipping Telegram when notify is unavailable jumps straight to พร้อมแล้ว', async () => {
    const tb = newCustomerTb()
    const notify = createFakeNotify()
    notify.telegram = async () => {
      throw new (await import('@/notify/client')).NotifyUnavailableError(503)
    }
    renderApp(tb, '/start', { layout: 'phone', notify })

    expect(await screen.findByText(phrase('ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง'))).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'ข้ามไปก่อน' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'พร้อมแล้ว' })).toBeInTheDocument()
  })

  test('visiting /start?step=4 renders พร้อมแล้ว and direct /start?step=2 unlinked lets user go back or skip to พร้อมแล้ว', async () => {
    const tb = newCustomerTb()
    const notify = createFakeNotify()
    const r1 = renderApp(tb, '/start?step=4', { layout: 'phone', notify })
    expect(await screen.findByRole('heading', { level: 2, name: 'พร้อมแล้ว' })).toBeInTheDocument()
    r1.unmount()

    renderApp(tb, '/start?step=2', { layout: 'phone', notify })
    expect(await screen.findByText(phrase('ยังไม่ได้เชื่อม Telegram'))).toBeInTheDocument()
    expect(screen.getByText(phrase('ยังไม่ได้เชื่อม Telegram — เรื่องสำคัญจะส่งตามช่องทางอื่นที่เปิดไว้ (เช่น Email) เชื่อมภายหลังได้ในตั้งค่า'))).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'กลับไปเชื่อม' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'รับแจ้งเตือนทาง Telegram' })).toBeInTheDocument()

    const r3 = renderApp(tb, '/start?step=2', { layout: 'phone', notify })
    await userEvent.click(await screen.findByRole('button', { name: 'ข้ามไปก่อน' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'พร้อมแล้ว' })).toBeInTheDocument()
    r3.unmount()
  })

  test('start wizard renders cleanly at phone and desk without BottomNav or axe violations', async () => {
    for (const layout of ['phone', 'desk'] as const) {
      const tb = newCustomerTb()
      const { container, unmount } = renderApp(tb, '/start', {
        layout,
        notify: createFakeNotify(),
      })
      await screen.findByRole('heading', { level: 2, name: 'รับแจ้งเตือนทาง Telegram' })
      expect(screen.queryByRole('navigation')).toBeNull()
      expect((await axe(container)).violations).toEqual([])
      unmount()
    }
  })
})
