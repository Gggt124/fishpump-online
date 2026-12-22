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

  test('step 1 links Telegram with 3s polling, step 2 tests message & shows troubleshooting hint, step 3 opens range edit, step 4 saves onboarded_at', async () => {
    const tb = newCustomerTb()
    const notify = createFakeNotify({ testResult: { ok: true } })
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    try {
      const { router } = renderApp(tb, '/start', { layout: 'phone', notify })

      expect(await screen.findByRole('heading', { level: 1, name: 'เริ่มใช้งาน' })).toBeInTheDocument()
      expect(screen.queryByRole('navigation')).toBeNull()
      expect(await screen.findByRole('heading', { level: 2, name: 'รับแจ้งเตือนทาง Telegram' })).toBeInTheDocument()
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
      await userEvent.click(screen.getByRole('button', { name: 'ส่งข้อความทดสอบ' }))
      expect(notify.testCalls).toBe(1)
      expect(await screen.findByText('ได้รับข้อความแล้วไหม?')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'ยังไม่ได้รับ' }))
      expect(await screen.findByText(phrase('เปิดแชตกับบอทแจ้งเตือน แล้วกด Start อีกรอบ หรือเช็กว่าไม่ได้ปิดเสียงแชต'))).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'ได้รับแล้ว' }))
      expect(await screen.findByRole('heading', { level: 2, name: 'ดูช่วงปกติของน้ำ' })).toBeInTheDocument()
      expect(screen.getByText(/24\.0–28\.0°/)).toBeInTheDocument()
      expect(screen.getByText(/7\.0–8\.2/)).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'แก้ช่วง' }))
      await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe('/settings/d1/safe?from=/start'))

      await act(async () => {
        await router.navigate('/start?step=3')
      })
      await userEvent.click(await screen.findByRole('button', { name: 'ใช้ช่วงนี้' }))

      expect(await screen.findByRole('heading', { level: 2, name: 'พร้อมแล้ว' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'ไปหน้าบ่อ' }))

      await waitFor(() => expect(router.state.location.pathname).toBe('/pond/d1'))
      expect(tb.savedSettings.some((p) => typeof (p.fishpump as { onboarded_at?: number })?.onboarded_at === 'number')).toBe(true)
    } finally {
      openSpy.mockRestore()
    }
  })

  test('skipping Telegram shows email-only warning and lets user advance or jump back to link', async () => {
    const tb = newCustomerTb()
    const notify = createFakeNotify()
    renderApp(tb, '/start', { layout: 'phone', notify })

    await userEvent.click(await screen.findByRole('button', { name: 'ข้ามไปก่อน' }))
    expect(await screen.findByText(phrase('ถ้ายังไม่เชื่อม เรื่องอันตรายจะส่งทาง email อย่างเดียว'))).toBeInTheDocument()
    expect(screen.getByText(phrase('ยังไม่ได้เชื่อม Telegram'))).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'กลับไปเชื่อม' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'รับแจ้งเตือนทาง Telegram' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'ข้ามไปก่อน' }))
    await userEvent.click(await screen.findByRole('button', { name: 'ข้ามไปก่อน' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'ดูช่วงปกติของน้ำ' })).toBeInTheDocument()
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
