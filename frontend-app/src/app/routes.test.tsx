import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, useBlocker } from 'react-router'
import { App } from '@/app/App'
import { DelayedFallback, preloadMainRoutes, preloadRouteForPath, RootLayout, shouldPreloadRoutes } from '@/app/routes'
import { BottomNav } from '@/ui/BottomNav'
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

test('archived /settings/:deviceId/people redirects to /settings', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  const { router } = renderApp(tb, '/settings/d1/people', { layout: 'desk' })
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

test('DelayedFallback stays hidden until delayMs elapses', () => {
  vi.useFakeTimers()
  try {
    render(<DelayedFallback delayMs={180}><p>กำลังโหลด…</p></DelayedFallback>)
    expect(screen.queryByText('กำลังโหลด…')).toBeNull()

    act(() => { vi.advanceTimersByTime(179) })
    expect(screen.queryByText('กำลังโหลด…')).toBeNull()

    act(() => { vi.advanceTimersByTime(1) })
    expect(screen.getByText('กำลังโหลด…')).toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})

test('BottomNav invokes onIntent on pointerenter, pointerdown, and focus', () => {
  const onIntent = vi.fn()
  render(
    <BottomNav
      tabs={[{ key: '/graph', text: 'กราฟ', icon: 'chart' }]}
      current=""
      onChange={() => {}}
      onIntent={onIntent}
    />,
  )
  const btn = screen.getByRole('button', { name: 'กราฟ' })
  fireEvent.pointerEnter(btn)
  fireEvent.pointerDown(btn)
  fireEvent.focus(btn)
  expect(onIntent).toHaveBeenCalledTimes(3)
  expect(onIntent).toHaveBeenCalledWith('/graph')
})

test('customer tabs reuse one persistent BottomNav DOM node and keep /start outside shell', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  const { router } = renderApp(tb, '/pond/d1', { layout: 'phone' })
  const nav = await screen.findByRole('navigation', { name: 'เมนู' })
  expect(document.querySelectorAll('.shell')).toHaveLength(1)

  await userEvent.click(screen.getByRole('button', { name: 'กราฟ' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/graph'))
  expect(screen.getByRole('navigation', { name: 'เมนู' })).toBe(nav)
  expect(document.querySelectorAll('.shell')).toHaveLength(1)

  await userEvent.click(screen.getByRole('button', { name: 'ตั้งค่า' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
  expect(screen.getByRole('navigation', { name: 'เมนู' })).toBe(nav)
  expect(document.querySelectorAll('.shell')).toHaveLength(1)
})

test('desktop /settings and /shop/settings render exactly one .shell', async () => {
  const tbCust = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  const first = renderApp(tbCust, '/settings', { layout: 'desk' })
  await waitFor(() => expect(document.querySelectorAll('.shell')).toHaveLength(1))
  expect(document.querySelectorAll('.sb')).toHaveLength(1)
  first.unmount()

  const tbOwner = createFakeTb({
    user: OWNER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { relay1_on: true }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  renderApp(tbOwner, '/shop/settings', { layout: 'desk' })
  await waitFor(() => expect(document.querySelectorAll('.shell')).toHaveLength(1))
  expect(document.querySelectorAll('.sb')).toHaveLength(1)
})

test('sub-tab content uses .rm-fade wrapper on /alerts and desktop /settings sub-routes', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  const alerts = renderApp(tb, '/alerts', { layout: 'phone' })
  await screen.findByRole('tablist', { name: 'หมวดแจ้งเตือน' })
  expect(document.querySelector('.al-stack .rm-fade')).not.toBeNull()
  alerts.unmount()

  renderApp(tb, '/settings/d1/safe', { layout: 'desk' })
  await waitFor(() => expect(document.querySelector('.rm-fade .set-body')).not.toBeNull())
})

test('logout clears last pond, add-pond draft, and graph prefs from storage', async () => {
  localStorage.setItem('fp.pond', 'd1')
  sessionStorage.setItem('fp.add', JSON.stringify({ step: 2, pond: 'secret' }))
  sessionStorage.setItem('fp.graphKind', 'ph')
  sessionStorage.setItem('fp.range', '30d')
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot({ telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } }, Date.now()),
    },
  })
  renderApp(tb, '/settings', { layout: 'phone' })
  await userEvent.click(await screen.findByRole('button', { name: 'ออกจากระบบ' }))
  await userEvent.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'ออกจากระบบ' }))
  await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })
  expect(localStorage.getItem('fp.pond')).toBeNull()
  expect(sessionStorage.getItem('fp.add')).toBeNull()
  expect(sessionStorage.getItem('fp.graphKind')).toBeNull()
  expect(sessionStorage.getItem('fp.range')).toBeNull()
})

test('customer logout from /settings followed by owner login lands on /shop without customer settings or 5 tabs', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot({ telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } }, Date.now()),
    },
  })
  tb.loginAs = async () => OWNER
  const { router } = renderApp(tb, '/settings', { layout: 'phone' })
  await userEvent.click(await screen.findByRole('button', { name: 'ออกจากระบบ' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ออกจากระบบ' }))
  await userEvent.click(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' }))
  await userEvent.type(screen.getByLabelText('อีเมล'), OWNER.email)
  await userEvent.type(screen.getByLabelText('รหัสผ่าน'), 'pw')
  await userEvent.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/shop'))
  const nav = await screen.findByRole('navigation', { name: 'เมนู' })
  expect(within(nav).getAllByRole('button').map((b) => b.textContent)).toEqual(['บ่อ', 'ลูกค้า', 'แจ้งเตือน', 'ตั้งค่า'])
})

test('expired session on /settings followed by owner login lands on /shop, not /settings', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot({ telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } }, Date.now()),
    },
  })
  tb.loginAs = async () => OWNER
  const { router } = renderApp(tb, '/settings', { layout: 'phone' })
  await screen.findByRole('button', { name: 'ออกจากระบบ' })
  act(() => tb.loseSession())
  await userEvent.click(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' }))
  await userEvent.type(screen.getByLabelText('อีเมล'), OWNER.email)
  await userEvent.type(screen.getByLabelText('รหัสผ่าน'), 'pw')
  await userEvent.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/shop'))
})

test.each(['/settings', '/settings/display', '/alerts', '/graph', '/start', '/pond'])(
  'owner visiting customer route %s redirects to /shop',
  async (path) => {
    const tb = createFakeTb({
      user: OWNER,
      snapshots: {
        d1: makeSnapshot({ telemetry: { relay1_on: true }, client: { alarm_rules: [] }, server: { active: true } }, Date.now()),
      },
    })
    const { router } = renderApp(tb, path, { layout: 'phone' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop'))
  },
)

test('owner visiting /pond/d1 without ?preview=1 redirects to /shop/pond/d1', async () => {
  const tb = createFakeTb({
    user: OWNER,
    snapshots: {
      d1: makeSnapshot({ telemetry: { relay1_on: true }, client: { alarm_rules: [] }, server: { active: true } }, Date.now()),
    },
  })
  const { router } = renderApp(tb, '/pond/d1', { layout: 'phone' })
  await waitFor(() => expect(router.state.location.pathname).toBe('/shop/pond/d1'))
})

test('customer visiting /shop/add/safe/d1 redirects to /pond', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot({ telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } }, Date.now()),
    },
  })
  const { router } = renderApp(tb, '/shop/add/safe/d1', { layout: 'phone' })
  await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/pond/))
})
