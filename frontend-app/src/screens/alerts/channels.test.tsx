import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { createFakeNotify, defaultNotifyMe } from '@/test/fakeNotify'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const NOW = Date.now()
const tb = () => createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { pt100_temp_c: 26.5, water_ph: 7.5 }, server: { active: true } }, NOW) } })

test('channels tab shows master toggle, independent channels, telegram critical-only lock, and quiet hours editor', async () => {
  const notify = createFakeNotify()
  renderApp(tb(), '/alerts/channels', { notify })

  expect(await screen.findByText('ยังไม่ได้เชื่อม Telegram')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'เชื่อม Telegram' })).toBeInTheDocument()
  expect(screen.getByText('somchai@gmail.com')).toBeInTheDocument()
  expect(screen.getByText('รอตั้งค่า SMTP')).toBeInTheDocument()
  expect(screen.getByText('รอ HTTPS')).toBeInTheDocument()

  // Unlinked Telegram hides channel on/off and level switches
  expect(screen.queryByRole('switch', { name: 'เปิดช่องทาง Telegram' })).toBeNull()
  expect(screen.queryByRole('switch', { name: 'รับเรื่องอันตรายทาง Telegram' })).toBeNull()

  // Master toggle OFF opens confirmation Dialog
  await userEvent.click(screen.getByRole('switch', { name: 'รับแจ้งเตือนออนไลน์' }))
  const masterDlg = await screen.findByRole('dialog', { name: 'ปิดรับแจ้งเตือนออนไลน์ทั้งหมดไหม?' })
  await userEvent.click(within(masterDlg).getByRole('button', { name: 'ปิดรับทั้งหมด' }))
  await waitFor(() => expect(notify.savedPrefs[0]).toEqual({ onlineEnabled: false }))

  // Email independent level switches (warning default false)
  await userEvent.click(screen.getByRole('switch', { name: 'รับเรื่องเตือนทาง Email' }))
  await waitFor(() => expect(notify.savedPrefs[1]).toEqual({ channels: { email: { levels: { warning: true } } } }))

  await userEvent.click(screen.getByRole('switch', { name: 'รับเรื่องข้อมูลทาง Email' }))
  await waitFor(() => expect(notify.savedPrefs[2]).toEqual({ channels: { email: { levels: { info: true } } } }))

  // Email critical OFF opens confirmation Dialog
  await userEvent.click(screen.getByRole('switch', { name: 'รับเรื่องอันตรายทาง Email' }))
  const emCritDlg = await screen.findByRole('dialog', { name: 'ปิดแจ้งเตือนอันตรายทาง Email ไหม?' })
  await userEvent.click(within(emCritDlg).getByRole('button', { name: 'ปิด' }))
  await waitFor(() => expect(notify.savedPrefs[3]).toEqual({ channels: { email: { levels: { critical: false } } } }))

  // Web Push stays disabled with pending HTTPS badge
  expect(screen.getByRole('switch', { name: 'เปิดช่องทาง Web Push' })).toBeDisabled()

  // Quiet hours toggle, time editing, inline from===to validation, and includeCritical confirm
  await userEvent.click(screen.getByRole('switch', { name: /ช่วงเงียบ 22:00–07:00/ }))
  await waitFor(() => expect(notify.savedPrefs[4]).toEqual({ quiet: { on: true, from: '22:00', to: '07:00' } }))

  const fromInput = screen.getByLabelText('เวลาเริ่มช่วงเงียบ')
  const toInput = screen.getByLabelText('เวลาจบช่วงเงียบ')
  await userEvent.clear(fromInput)
  await userEvent.type(fromInput, '07:00')
  expect(await screen.findByText('เวลาเริ่มและเวลาจบต้องไม่เท่ากัน')).toBeInTheDocument()
  expect(notify.savedPrefs).toHaveLength(5)
  await userEvent.clear(toInput)
  await userEvent.type(toInput, '08:30')
  await waitFor(() => expect(notify.savedPrefs[5]).toEqual({ quiet: { from: '07:00', to: '08:30' } }))

  await userEvent.click(screen.getByRole('switch', { name: 'รวมเรื่องอันตรายด้วย' }))
  const qCritDlg = await screen.findByRole('dialog', { name: 'ให้เรื่องอันตรายเงียบในช่วงเงียบไหม?' })
  await userEvent.click(within(qCritDlg).getByRole('button', { name: 'เปิดใช้' }))
  await waitFor(() => expect(notify.savedPrefs[6]).toEqual({ quiet: { includeCritical: true } }))
})

test('linked channels shows test, confirmable telegram disable/unlink, locked-off warning/info, and broken strip', async () => {
  const notify = createFakeNotify({
    state: defaultNotifyMe({
      telegram: { state: 'linked', username: 'somchai_koi' },
    }),
  })
  const a = renderApp(tb(), '/alerts/channels', { notify })
  expect(await screen.findByText('เชื่อมแล้ว (@somchai_koi)')).toBeInTheDocument()

  // Telegram warning/info rows are locked OFF with visible badge (never sr-only "เปิดเสมอ")
  const lockedBadges = screen.getAllByText('ล็อกปิด')
  expect(lockedBadges).toHaveLength(2)
  expect(screen.queryByText('เปิดเสมอ')).toBeNull()
  expect(screen.getByRole('switch', { name: 'รับเรื่องเตือนทาง Telegram' })).toBeDisabled()
  expect(screen.getByRole('switch', { name: 'รับเรื่องข้อมูลทาง Telegram' })).toBeDisabled()

  // Turning off Telegram channel while critical is active asks confirmation
  await userEvent.click(screen.getByRole('switch', { name: 'เปิดช่องทาง Telegram' }))
  const chDlg = await screen.findByRole('dialog', { name: 'ปิดช่องทาง Telegram ไหม?' })
  await userEvent.click(within(chDlg).getByRole('button', { name: 'ปิดช่องทาง' }))
  await waitFor(() => expect(notify.savedPrefs[0]).toEqual({ channels: { telegram: { enabled: false } } }))

  // Test button still sends while paused
  await userEvent.click(screen.getByRole('button', { name: 'ส่งทดสอบ' }))
  await waitFor(() => expect(notify.testCalls).toBe(1))

  await userEvent.click(screen.getByRole('button', { name: 'เลิกเชื่อม Telegram' }))
  const dlg = await screen.findByRole('dialog', { name: 'เลิกเชื่อม Telegram ไหม?' })
  await userEvent.click(within(dlg).getByRole('button', { name: 'เลิกเชื่อม' }))
  await waitFor(() => expect(notify.unlinkCalls).toBe(1))
  expect(await screen.findByText('ยังไม่ได้เชื่อม Telegram')).toBeInTheDocument()
  a.unmount()

  const broken = createFakeNotify({
    state: defaultNotifyMe({
      telegram: { state: 'broken', username: 'somchai_koi' },
    }),
  })
  renderApp(tb(), '/alerts/channels', { notify: broken })
  expect(await screen.findByText(phrase('Telegram หลุด · ข้อความเตือนอาจส่งไม่ถึง'))).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'เชื่อมใหม่' })).toBeInTheDocument()
})

test('channels tab degrades cleanly when fp-notify is unavailable and desk shows critical-only preview', async () => {
  const down = createFakeNotify({ unavailable: true })
  const a = renderApp(tb(), '/alerts/channels', { notify: down })
  expect(await screen.findByText(phrase('ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง'))).toBeInTheDocument()
  a.unmount()

  const notify = createFakeNotify()
  const desk = renderApp(tb(), '/alerts/channels', { layout: 'desk', notify })
  const preview = await screen.findByRole('complementary', { name: 'ตัวอย่างข้อความ Telegram' })
  expect(within(preview).getByText(/อันตราย · บ่อหน้าบ้าน/)).toBeInTheDocument()
  expect(within(preview).queryByText(/เตือน · บ่อหลังบ้าน/)).toBeNull()
  expect(within(preview).queryByText(/ส่ง email ซ้ำด้วยเสมอ/)).toBeNull()
  expect(await axe(desk.container)).toHaveNoViolations()
})

test('telegram link screen transitions through steps -> 3s poll -> linked state and returns to channels', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
  try {
    const notify = createFakeNotify()
    const { router } = renderApp(tb(), '/alerts/telegram', { notify })

    await screen.findByRole('button', { name: 'เปิด Telegram' })
    await userEvent.click(screen.getByRole('button', { name: 'เปิด Telegram' }))
    await waitFor(() => expect(notify.linkCalls).toBe(1))
    expect(openSpy).toHaveBeenCalledWith('https://t.me/fishpump_bot?start=mock-token', '_blank', 'noopener,noreferrer')
    expect(await screen.findByText(phrase('รอคุณกด Start ใน Telegram…'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'เปิด Telegram อีกครั้ง' })).toHaveAttribute('href', 'https://t.me/fishpump_bot?start=mock-token')

    notify.state = { ...notify.state, telegram: { state: 'linked', username: 'somchai_koi' } }
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100)
    })

    expect(await screen.findByText('เชื่อมแล้ว')).toBeInTheDocument()
    expect(screen.getByText(/@somchai_koi/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'ส่งข้อความทดสอบ' }))
    await waitFor(() => expect(notify.testCalls).toBe(1))

    await userEvent.click(screen.getByRole('button', { name: 'เสร็จ' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/alerts/channels'))
  } finally {
    openSpy.mockRestore()
    vi.useRealTimers()
  }
})

test('channels and telegram link pass axe on phone', async () => {
  const ch = renderApp(tb(), '/alerts/channels', { notify: createFakeNotify() })
  await screen.findByText('ยังไม่ได้เชื่อม Telegram')
  expect(await axe(ch.container)).toHaveNoViolations()
  ch.unmount()

  const tg = renderApp(tb(), '/alerts/telegram', { notify: createFakeNotify() })
  await screen.findByRole('button', { name: 'เปิด Telegram' })
  expect(screen.getByText(phrase('เรื่องอันตรายของบ่อจะเด้งถึงมือถือทันที แม้ไม่ได้เปิดแอป'))).toBeInTheDocument()
  expect(await axe(tg.container)).toHaveNoViolations()
  tg.unmount()

  const pausedNotify = createFakeNotify({
    state: defaultNotifyMe({
      telegram: { state: 'linked', username: 'somchai_koi' },
      channels: {
        telegram: { enabled: false, levels: { critical: true, warning: false, info: false } },
        email: { enabled: true, levels: { critical: true, warning: false, info: false } },
        webPush: { enabled: false, levels: { critical: true, warning: false, info: false }, available: false },
      },
    }),
  })
  const pausedView = renderApp(tb(), '/alerts/telegram', { notify: pausedNotify })
  expect(await screen.findByText(phrase('เชื่อมติดแล้ว แต่ตอนนี้ปิดรับแจ้งเตือนทาง Telegram อยู่'))).toBeInTheDocument()
  expect(pausedNotify.savedPrefs).toHaveLength(0)
  pausedView.unmount()

  const backTest = renderApp(tb(), '/alerts/telegram', { notify: createFakeNotify() })
  await userEvent.click(await screen.findByRole('button', { name: 'กลับ' }))
  await waitFor(() => expect(backTest.router.state.location.pathname).toBe('/alerts/channels'))
})

test('settings notify flow opens /settings/notify/telegram and returns to /settings/notify on back and completion', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
  try {
    const notify = createFakeNotify()
    const { router } = renderApp(tb(), '/settings/notify', { layout: 'phone', notify })

    await userEvent.click(await screen.findByRole('button', { name: 'เชื่อม Telegram' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/notify/telegram'))
    expect(screen.getByRole('navigation', { name: 'เมนู' }).querySelector('[aria-current="page"]')).toHaveTextContent('ตั้งค่า')

    await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/notify'))

    await userEvent.click(await screen.findByRole('button', { name: 'เชื่อม Telegram' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/notify/telegram'))
    await userEvent.click(await screen.findByRole('button', { name: 'เปิด Telegram' }))
    notify.state = { ...notify.state, telegram: { state: 'linked', username: 'somchai_koi' } }
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100)
    })
    await userEvent.click(await screen.findByRole('button', { name: 'เสร็จ' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/notify'))
  } finally {
    openSpy.mockRestore()
    vi.useRealTimers()
  }
})
