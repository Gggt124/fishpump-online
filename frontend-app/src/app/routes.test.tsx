import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, useBlocker } from 'react-router'
import { App } from '@/app/App'
import { preloadMainRoutes, preloadRouteForPath, RootLayout, shouldPreloadRoutes } from '@/app/routes'
import { CUSTOMER, createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
import { renderApp } from '@/test/renderApp'

test.each(['/shop', '/pond'])('archived technician account is blocked at %s and can sign out', async (path) => {
  const tb = createFakeTb({ user: { ...OWNER, fishpumpRole: 'technician' } })
  renderApp(tb, path)
  expect(await screen.findByText('บัญชีช่างถูกปิดใช้งานชั่วคราว')).toBeInTheDocument()
  expect(screen.getByText(/ระบบรองรับเฉพาะบัญชีเจ้าของธุรกิจและลูกค้า/)).toBeInTheDocument()
  expect(screen.queryByRole('navigation', { name: 'เมนู' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'ออกจากระบบ' }))
  expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
})

test('archived family account acts as a plain customer in settings', async () => {
  const tb = createFakeTb({
    user: { ...CUSTOMER, fishpumpRole: 'family' },
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  renderApp(tb, '/settings', { layout: 'phone' })
  expect(await screen.findByText(/ลูกค้า · 1 บ่อ/)).toBeInTheDocument()
  expect(screen.queryByText(/คนในบ้าน/)).toBeNull()
})

test.each(['/shop/settings/techs', '/shop/settings/roles'])(
  'archived shop staff route %s redirects to /shop/settings',
  async (path) => {
    const tb = createFakeTb({
      user: OWNER,
      snapshots: {
        d1: makeSnapshot(
          { telemetry: { relay1_on: true }, client: { alarm_rules: [] }, server: { active: true } },
          Date.now(),
        ),
      },
    })
    const { router } = renderApp(tb, path, { layout: 'desk' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/settings'))
  },
)

test('archived /settings/unit-price redirects to /settings', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  const { router } = renderApp(tb, '/settings/unit-price', { layout: 'desk' })
  await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
})

test('customer visiting /shop is redirected to /pond', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  const { router } = renderApp(tb, '/shop')
  await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/pond/))
})

test('useBlocker works under the app routes', () => {
  const Probe = () => {
    useBlocker(false)
    return <p>probe ok</p>
  }
  const router = createMemoryRouter(
    [{ element: <RootLayout />, children: [{ path: '/probe', element: <Probe /> }] }],
    { initialEntries: ['/probe'] },
  )
  render(<App tb={createFakeTb()} router={router} />)
  expect(screen.getByText('probe ok')).toBeInTheDocument()
})

test('a signed-out visit to /pond lands on the login page', async () => {
  renderApp(createFakeTb({ user: null }), '/pond')
  expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
})

test.each([['phone', false, false], ['narrow', true, false], ['desk', true, true]] as const)(
  'renderApp(…, { layout: %s }) puts the viewport in that layout (doc 5 4.2)',
  async (layout, narrowUp, deskUp) => {
    renderApp(createFakeTb({ user: null }), '/pond', { layout })
    expect(window.matchMedia('(min-width: 768px)').matches).toBe(narrowUp)
    expect(window.matchMedia('(min-width: 1024px)').matches).toBe(deskUp)
    expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
  },
)

test('shouldPreloadRoutes returns false when navigator.connection.saveData is true', () => {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  const prev = nav.connection
  Object.defineProperty(nav, 'connection', { configurable: true, value: { saveData: true } })
  try {
    expect(shouldPreloadRoutes()).toBe(false)
    expect(() => preloadMainRoutes('customer')).not.toThrow()
  } finally {
    Object.defineProperty(nav, 'connection', { configurable: true, value: prev })
  }
})

test('preloadRouteForPath respects saveData and accepts primary and secondary paths', () => {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  const prev = nav.connection
  Object.defineProperty(nav, 'connection', { configurable: true, value: { saveData: true } })
  try {
    expect(() => preloadRouteForPath('/graph')).not.toThrow()
    expect(() => preloadRouteForPath('/settings/d1/safe')).not.toThrow()
    expect(() => preloadRouteForPath('/alerts/rules/new')).not.toThrow()
    expect(() => preloadRouteForPath('/shop/customers')).not.toThrow()
  } finally {
    Object.defineProperty(nav, 'connection', { configurable: true, value: prev })
  }
})
