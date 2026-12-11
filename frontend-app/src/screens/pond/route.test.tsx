import { act, screen, waitFor } from '@testing-library/react'
import { lastPond } from '@/pond/usePonds'
import { createFakeTb } from '@/test/fakeTb'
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

test('graph and settings still render in the old look', async () => {
  const { container, router } = renderApp(twoPonds(), '/graph')
  expect(await screen.findByRole('tab', { name: 'คุณภาพน้ำ', selected: true })).toBeInTheDocument()
  expect(container.querySelector('.ph')).not.toBeNull()
  expect(container.querySelector('.f')).toBeNull()

  await act(() => router.navigate('/settings'))
  expect(await screen.findByRole('heading', { level: 1, name: 'ตั้งค่า' })).toBeInTheDocument()
  expect(container.querySelector('.ph')).not.toBeNull()
  expect(container.querySelector('.f')).toBeNull()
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
  expect(await screen.findByRole('tab', { name: 'คุณภาพน้ำ', selected: true })).toBeInTheDocument()
  tb.ponds = [...tb.ponds, { id: 'p3', name: 'fishpump-000003', label: 'บ่อ ค' }]
  tb.snapshots.p3 = okSnapshot(NOW)
  // the cached list is past its 10 s staleTime, so opening the pond page refetches it in the background
  const realNow = Date.now.bind(Date)
  const later = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 11_000)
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

test.each([
  ['/pond/p1/water/temp', 'อุณหภูมิน้ำ'],
  ['/pond/p1/water/ph', 'ค่า pH'],
  ['/pond/p1/wash', 'ล้างกรอง'],
  ['/pond/p1/power', 'ไฟฟ้า'],
])('%s shows its title and the moving stand-in for now', async (path, title) => {
  renderApp(twoPonds(), path)
  expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
  expect(screen.getByText(phrase('กำลังย้ายหน้านี้'))).toBeInTheDocument()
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
