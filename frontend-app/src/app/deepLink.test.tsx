import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { safeFrom } from '@/app/safeFrom'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { renderApp } from '@/test/renderApp'
import { setReducedMotion } from '@/test/setup'

const NOW = Date.now()
const healthy = () =>
  makeSnapshot({ telemetry: { pt100_temp_c: 26.4, water_ph: 7.6, relay1_on: true, dry_run_state: 'monitor' }, server: { active: true } }, NOW)

test('safeFrom accepts same-origin paths and rejects external/protocol-relative open redirects', () => {
  expect(safeFrom('/alerts/al-42?tab=1')).toBe('/alerts/al-42?tab=1')
  expect(safeFrom('/alerts')).toBe('/alerts')
  expect(safeFrom('//evil.com')).toBeNull()
  expect(safeFrom('https://evil.com/alerts')).toBeNull()
  expect(safeFrom('/\\evil.com')).toBeNull()
  expect(safeFrom('/login')).toBeNull()
  expect(safeFrom(undefined)).toBeNull()
  expect(safeFrom(123)).toBeNull()
})

test('deep-link while signed out saves location.state.from and returns after login', async () => {
  setReducedMotion(true)
  const tb = createFakeTb({ user: null, snapshots: { d1: healthy() } })
  const { router } = renderApp(tb, '/alerts/al-42?tab=1')

  expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/login')
  expect(router.state.location.state).toEqual({ from: '/alerts/al-42?tab=1' })

  await userEvent.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
  await userEvent.type(screen.getByLabelText('อีเมล'), 'somchai@gmail.com')
  await userEvent.type(screen.getByLabelText('รหัสผ่าน'), 'pw')
  await userEvent.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))

  await screen.findByRole('heading', { name: 'ไม่พบเรื่องนี้ในรายการที่ยังค้าง' })
  expect(router.state.location.pathname + router.state.location.search).toBe('/alerts/al-42?tab=1')
})

test('signed-in user visiting /login with unsafe open redirect lands on home, not evil host', async () => {
  const { router } = renderApp(createFakeTb({ snapshots: { d1: healthy() } }), '/')
  await screen.findByRole('button', { name: /บ่อหน้าบ้าน/ })

  await act(async () => {
    await router.navigate('/login', { state: { from: '//evil.com' } })
  })
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/d1'))
})
