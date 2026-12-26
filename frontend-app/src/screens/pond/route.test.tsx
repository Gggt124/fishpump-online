import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { lastPond } from '@/pond/usePonds'
import { CUSTOMER, createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { setViewportWidth } from '@/test/setup'
import { okSnapshot } from '@/test/snapshots'

const NOW = Date.now()

/** two ponds; บ่อ ก sorts first by name, so /pond opens it when nothing else decides */
function twoPonds() {
  return createFakeTb({
    ponds: [
      { id: 'p1', name: 'fishpump-000001', label: 'บ่อ ก' },
      { id: 'p2', name: 'fishpump-000002', label: 'บ่อ ข' },
    ],
    snapshots: { p1: okSnapshot(NOW), p2: okSnapshot(NOW) },
  })
}

test('the pond page sits in the F root, never inside .ph', async () => {
  const { container } = renderApp(twoPonds(), '/pond/p1')
  await waitFor(() => expect(container.querySelector('.f')).not.toBeNull())
  expect(container.querySelector('.f')!.closest('.ph')).toBeNull()
})

test('graph and settings render in F without .ph', async () => {
  const { container, router } = renderApp(twoPonds(), '/graph')
  expect(await screen.findByRole('radiogroup', { name: 'เลือกค่าที่ดู' })).toBeInTheDocument()
  expect(container.querySelector('.f')).not.toBeNull()
  expect(container.querySelector('.ph')).toBeNull()

  await act(() => router.navigate('/settings'))
  expect(await screen.findByRole('heading', { level: 1, name: 'ตั้งค่า' })).toBeInTheDocument()
  expect(container.querySelector('.f')).not.toBeNull()
  expect(container.querySelector('.ph')).toBeNull()
})

test('an unknown pond goes back to /pond and says ไม่พบหน้านี้', async () => {
  const { router } = renderApp(twoPonds(), '/pond/nope/pump')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
  expect(await screen.findAllByText(phrase('ไม่พบหน้านี้'))).toHaveLength(1)
})

test('a pond missing from a stale cached list waits for the refetch before saying ไม่พบหน้านี้', async () => {
  // a pond just added to the account, opened from another tab (an alert link): the cached list does not have it yet
  const tb = twoPonds()
  const { router } = renderApp(tb, '/pond/p1')
  await waitFor(() => expect(lastPond()).toBe('p1'))
  await act(() => router.navigate('/graph'))
  expect(await screen.findByRole('radiogroup', { name: 'เลือกค่าที่ดู' })).toBeInTheDocument()
  tb.ponds = [...tb.ponds, { id: 'p3', name: 'fishpump-000003', label: 'บ่อ ค' }]
  tb.snapshots.p3 = okSnapshot(NOW)
  // the cached list is past its 5 m STALE_TIME.static, so opening the pond page refetches it in the background
  const realNow = Date.now.bind(Date)
  const later = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 5 * 60_000 + 1_000)
  try {
    await act(() => router.navigate('/pond/p3'))
    await waitFor(() => expect(lastPond()).toBe('p3'))
    expect(router.state.location.pathname).toBe('/pond/p3')
    expect(screen.queryByText(phrase('ไม่พบหน้านี้'))).toBeNull()
  } finally {
    later.mockRestore()
  }
})

test('water/:kind with a wrong kind goes back to the pond page', async () => {
  const { router } = renderApp(twoPonds(), '/pond/p1/water/salt')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
  expect(await screen.findAllByText(phrase('ไม่พบหน้านี้'))).toHaveLength(1)
})

test('one live link for the page and its Drawer, across a resize', async () => {
  const tb = twoPonds()
  renderApp(tb, '/pond/p1/pump', { layout: 'desk' })
  expect(await screen.findByRole('heading', { name: 'ปั๊มน้ำ' })).toBeInTheDocument()
  await waitFor(() => expect(tb.subscribers('p1')).toBe(1))
  const opened = tb.opened('p1')

  act(() => setViewportWidth(390))
  expect(screen.getByRole('heading', { name: 'ปั๊มน้ำ' })).toBeInTheDocument()
  expect(tb.subscribers('p1')).toBe(1)

  act(() => setViewportWidth(1280))
  expect(screen.getByRole('heading', { name: 'ปั๊มน้ำ' })).toBeInTheDocument()
  expect(tb.subscribers('p1')).toBe(1)
  expect(tb.opened('p1')).toBe(opened)
})

test('the pond chosen is remembered', async () => {
  renderApp(twoPonds(), '/pond/p2')
  await waitFor(() => expect(lastPond()).toBe('p2'))
})

test('PondIndex redirects immediately when the account has a single pond even before snapshot settles', async () => {
  const tb = createFakeTb({
    ponds: [{ id: 'p1', name: 'fishpump-000001', label: 'บ่อเดียว' }],
    snapshots: { p1: okSnapshot(NOW) },
  })
  tb.snapshot = () => new Promise(() => {}) // never resolves
  const { router } = renderApp(tb, '/pond')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
})

test('PondIndex caps waiting for settled summaries at 2 s when multiple ponds exist', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const tb = twoPonds()
    tb.snapshot = () => new Promise(() => {}) // never resolves
    const { router } = renderApp(tb, '/pond')
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond'))
    await act(async () => {
      vi.advanceTimersByTime(1_500)
    })
    expect(router.state.location.pathname).toBe('/pond')
    await act(async () => {
      vi.advanceTimersByTime(600)
    })
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
  } finally {
    vi.useRealTimers()
  }
})

test('customer pond tab links directly to lastPond even when another pond has danger', async () => {
  localStorage.setItem('fp.pond', 'p2')
  try {
    const tb = createFakeTb({
      user: CUSTOMER,
      ponds: [
        { id: 'p1', name: 'fishpump-1', label: 'บ่อ 1' },
        { id: 'p2', name: 'fishpump-2', label: 'บ่อ 2' },
      ],
      snapshots: {
        p1: makeSnapshot({ telemetry: { water_ph: 7.4 }, server: { active: true } }, NOW),
        p2: makeSnapshot({ telemetry: { water_ph: 7.5 }, server: { active: true } }, NOW),
      },
      alarms: {
        p1: [
          {
            id: 'a1',
            type: 'ph_high',
            severity: 'CRITICAL',
            acknowledged: false,
            startTs: NOW - 60_000,
            name: null,
            ruleId: null,
            deviceId: 'p1',
            signal: 'water_ph',
            value: 9.2,
            status: 'ACTIVE',
            clearTs: null,
            shopAck: null,
          },
        ],
      },
    })
    const { router } = renderApp(tb, '/settings', { layout: 'phone' })
    await screen.findByText(/ลูกค้า/)
    await userEvent.click(screen.getByRole('button', { name: 'บ่อ' }))
    expect(router.state.location.pathname).toBe('/pond/p2')
  } finally {
    localStorage.removeItem('fp.pond')
  }
})
