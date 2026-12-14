import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { createFakeNotify } from '@/test/fakeNotify'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const NOW = Date.now()
const tb = () => createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { pt100_temp_c: 26.5, water_ph: 7.5 }, server: { active: true } }, NOW) } })

test('channels tab shows unlinked telegram, read-only email, locked critical, and saves level/quiet toggles', async () => {
  const notify = createFakeNotify()
  renderApp(tb(), '/alerts/channels', { notify })

  expect(await screen.findByText('ยังไม่ได้เชื่อม Telegram')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'เชื่อม Telegram' })).toBeInTheDocument()
  expect(screen.getByText('somchai@gmail.com')).toBeInTheDocument()

  expect(screen.getByRole('switch', { name: 'แจ้งเตือนระดับอันตราย' })).toHaveAttribute('aria-disabled', 'true')
  await userEvent.click(screen.getByRole('switch', { name: 'แจ้งเตือนระดับเตือน' }))
  await waitFor(() => expect(notify.savedPrefs[0]).toEqual({ levels: { warning: false } }))

  await userEvent.click(screen.getByRole('switch', { name: 'แจ้งเตือนระดับข้อมูล' }))
  await waitFor(() => expect(notify.savedPrefs[1]).toEqual({ levels: { info: true } }))

  await userEvent.click(screen.getByRole('switch', { name: /ช่วงเงียบ 22:00–06:00/ }))
  await waitFor(() => expect(notify.savedPrefs[2]).toEqual({ quiet: { on: true, from: '22:00', to: '06:00' } }))
})

test('linked channels shows test and confirmable unlink, and broken shows reconnect strip', async () => {
  const notify = createFakeNotify({
    state: { telegram: { state: 'linked', username: 'somchai_koi' }, email: 'somchai@gmail.com', levels: { warning: true, info: false }, quiet: { on: false, from: '22:00', to: '06:00' } },
  })
  const a = renderApp(tb(), '/alerts/channels', { notify })
  expect(await screen.findByText('เชื่อมแล้ว (@somchai_koi)')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'ส่งทดสอบ' }))
  await waitFor(() => expect(notify.testCalls).toBe(1))

  await userEvent.click(screen.getByRole('button', { name: 'เลิกเชื่อม Telegram' }))
  const dlg = await screen.findByRole('dialog', { name: 'เลิกเชื่อม Telegram ไหม?' })
  await userEvent.click(within(dlg).getByRole('button', { name: 'เลิกเชื่อม' }))
  await waitFor(() => expect(notify.unlinkCalls).toBe(1))
  expect(await screen.findByText('ยังไม่ได้เชื่อม Telegram')).toBeInTheDocument()
  a.unmount()

  const broken = createFakeNotify({
    state: { telegram: { state: 'broken', username: 'somchai_koi' }, email: 'somchai@gmail.com', levels: { warning: true, info: false }, quiet: { on: false, from: '22:00', to: '06:00' } },
  })
  renderApp(tb(), '/alerts/channels', { notify: broken })
  expect(await screen.findByText(phrase('Telegram หลุด · ข้อความเตือนอาจส่งไม่ถึง'))).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'เชื่อมใหม่' })).toBeInTheDocument()
})

test('channels tab degrades cleanly when fp-notify is unavailable and desk shows preview', async () => {
  const down = createFakeNotify({ unavailable: true })
  const a = renderApp(tb(), '/alerts/channels', { notify: down })
  expect(await screen.findByText(phrase('ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง'))).toBeInTheDocument()
  a.unmount()

  const notify = createFakeNotify()
  const desk = renderApp(tb(), '/alerts/channels', { layout: 'desk', notify })
  expect(await screen.findByText('ตัวอย่างข้อความ Telegram')).toBeInTheDocument()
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
  expect(await axe(tg.container)).toHaveNoViolations()
  tg.unmount()

  const backTest = renderApp(tb(), '/alerts/telegram', { notify: createFakeNotify() })
  await userEvent.click(await screen.findByRole('button', { name: 'กลับ' }))
  await waitFor(() => expect(backTest.router.state.location.pathname).toBe('/alerts/channels'))
})
