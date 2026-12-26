import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { PageFrame } from '@/app/frames'
import { FRoot } from '@/app/FRoot'
import type { Layout } from '@/app/layout'
import { SessionProvider } from '@/app/session'
import { useCustomerBell, useOtherPondDanger } from '@/app/shells/customerChrome'
import { CUSTOMER_TABS } from '@/app/shells/nav'
import { ShellProvider } from '@/app/shells/ShellContext'
import { lastPond, usePonds } from '@/pond/usePonds'
import type { TbAlarm } from '@/tb/client'
import { TbProvider } from '@/tb/context'
import { createFakeTb, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { lockedSnapshot, okSnapshot } from '@/test/snapshots'
import { PondPicker } from './PondPicker'

const NOW = Date.now()

/** บ่อ ก is fine, บ่อ ข has its pump locked (bad) */
function twoPonds(extra: Partial<Parameters<typeof createFakeTb>[0]> = {}) {
  return createFakeTb({
    ponds: [
      { id: 'p1', name: 'fishpump-000001', label: 'บ่อ ก' },
      { id: 'p2', name: 'fishpump-000002', label: 'บ่อ ข' },
    ],
    snapshots: { p1: okSnapshot(NOW), p2: lockedSnapshot(NOW) },
    ...extra,
  })
}

function alarm(over: Partial<TbAlarm>): TbAlarm {
  return {
    id: 'a', type: 'rule_2', severity: 'MAJOR', acknowledged: false, startTs: NOW - 30 * 60_000, name: 'น้ำอุ่นกว่าปกติ',
    ruleId: 2, deviceId: 'p1', signal: 'pt100_temp_c', value: 29.3, status: 'ACTIVE', clearTs: null, shopAck: null, ...over,
  }
}

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

/** A page of the customer F shell on a fake ThingsBoard, at `path`, for the parts no route renders yet. */
function renderPage(tb: FakeTb, path: string, page: ReactNode, layout: Layout = 'phone') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [{ path: '*', element: (
      <FRoot theme="light" motion forceLayout={layout}>
        <ShellProvider kind="customer" tabs={CUSTOMER_TABS}>
          {page}
          <Where />
        </ShellProvider>
      </FRoot>
    ) }],
    { initialEntries: [path] },
  )
  const view = render(
    <QueryClientProvider client={qc}>
      <TbProvider client={tb}>
        <SessionProvider>
          <RouterProvider router={router} />
        </SessionProvider>
      </TbProvider>
    </QueryClientProvider>,
  )
  return { ...view, router }
}

test('desk menu lists my ponds with their state; a click opens that pond', async () => {
  const { router } = renderApp(twoPonds(), '/pond/p1/power', { layout: 'desk' })
  // the page frame replaces its shell once the pond list arrives: read the menu after that
  await screen.findByRole('heading', { name: 'ไฟฟ้า' })
  const nav = screen.getByRole('navigation', { name: 'เมนู' })
  expect(within(nav).getByText('บ่อของฉัน')).toBeInTheDocument()
  const ok = within(nav).getByRole('button', { name: /^บ่อ ก/ })
  const bad = within(nav).getByRole('button', { name: /^บ่อ ข/ })
  await waitFor(() => expect(bad).toHaveTextContent('ต้องแก้'))
  await waitFor(() => expect(ok).toHaveTextContent('ปกติ · 26.4°'))
  expect(bad.querySelector('.nd.bad')).not.toBeNull()
  expect(ok.querySelector('.nd.bad')).toBeNull()
  expect(ok).toHaveAttribute('aria-current', 'page')
  await userEvent.click(bad)
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p2'))
  expect(lastPond()).toBe('p2')
})

test('desk footer shows only the account; the old shop contact box is gone', async () => {
  const { container } = renderApp(twoPonds({ shop: { name: 'ร้านปลาสวย', phone: '021234567' } }), '/pond/p1', { layout: 'desk' })
  await screen.findByRole('button', { name: 'ติดต่อ' })
  expect(container.querySelector('.sbox')).toBeNull()
  expect(within(container.querySelector('.sfoot') as HTMLElement).queryByText('021234567')).toBeNull()
  expect(container.querySelector('.ub')).toHaveTextContent('ลูกค้า · somchai@gmail.com')
  // the account is in the menu's footer and in the top bar, as on the board
  expect(screen.getAllByRole('button', { name: /สมชาย/ })).toHaveLength(2)
})

test('desk pond header has ติดต่อ, which opens the global contact page', async () => {
  const { router } = renderApp(twoPonds({ shop: { name: 'ร้านปลาสวย', phone: '021234567' } }), '/pond/p1', { layout: 'desk' })
  await userEvent.click(await screen.findByRole('button', { name: 'ติดต่อ' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/settings/contact'))
  expect(await screen.findByRole('heading', { name: 'ช่องทางติดต่อ' })).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: /โทร 021234567/ })).toHaveAttribute('href', 'tel:021234567')
})

test('narrow rail shows the ponds too', async () => {
  const { container, router } = renderApp(twoPonds(), '/pond/p1/wash', { layout: 'narrow' })
  await waitFor(() => expect(container.querySelectorAll('.rail .rpd .ri')).toHaveLength(2))
  await userEvent.click(screen.getByRole('button', { name: 'บ่อ ข' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p2'))
})

function Picker({ current }: { current: string }) {
  const { ponds } = usePonds()
  return <PondPicker open onClose={() => {}} ponds={ponds} current={current} />
}

test('phone: the title opens เลือกบ่อ, and a choice keeps the sub-page', async () => {
  // the pond page title opens the picker once Task 6 rewrites it; until then the picker is rendered alone
  const { router } = renderPage(twoPonds(), '/pond/p1/pump', <Picker current="p1" />)
  const sheet = await screen.findByRole('dialog', { name: 'เลือกบ่อ' })
  const group = within(sheet).getByRole('radiogroup')
  await waitFor(() => expect(within(group).getAllByRole('radio')).toHaveLength(2))
  // the pond in danger comes first, with its state
  const [first, second] = within(group).getAllByRole('radio')
  expect(first).toHaveTextContent('บ่อ ข')
  await waitFor(() => expect(first).toHaveTextContent('ต้องแก้'))
  expect(second).toHaveTextContent('บ่อ ก')
  await waitFor(() => expect(second).toHaveTextContent('ปกติ · 26.4°'))
  expect(second).toHaveAttribute('aria-checked', 'true')
  expect(within(sheet).getByText(phrase('อยากเพิ่มบ่อใหม่ ให้ร้านที่ดูแลเพิ่มให้ แล้วบ่อจะขึ้นในรายการนี้เอง'))).toBeInTheDocument()
  await userEvent.click(first)
  expect(router.state.location.pathname).toBe('/pond/p2/pump')
  expect(lastPond()).toBe('p2')
})

function BellPage() {
  const { bell, popover } = useCustomerBell()
  return (
    <PageFrame title="บ่อ" bell={bell}>
      {popover}
    </PageFrame>
  )
}

test.each<Layout>(['phone', 'desk'])('the bell counts unacknowledged alerts and shows the worst three (%s)', async (layout) => {
  const tb = twoPonds({
    snapshots: { p1: okSnapshot(NOW), p2: okSnapshot(NOW) },
    alarms: {
      p1: [
        alarm({ id: 'w1', severity: 'WARNING', name: 'ค่า pH ใกล้ขอบ', startTs: NOW - 60_000 }),
        alarm({ id: 'm1', severity: 'MAJOR', name: 'น้ำอุ่นกว่าปกติ', startTs: NOW - 50 * 60_000 }),
        alarm({ id: 'old', severity: 'CRITICAL', name: 'รับทราบแล้ว', acknowledged: true }),
      ],
      p2: [
        alarm({ id: 'c1', deviceId: 'p2', severity: 'CRITICAL', name: 'น้ำร้อนเกิน', startTs: NOW - 90 * 60_000 }),
        alarm({ id: 'n1', deviceId: 'p2', severity: 'MINOR', name: 'ไฟตก', startTs: NOW - 2 * 60_000 }),
      ],
    },
  })
  renderPage(tb, '/pond/p1', <BellPage />, layout)
  const bell = await screen.findByRole('button', { name: /แจ้งเตือน 4/ })
  await userEvent.click(bell)
  const box = await screen.findByRole('dialog', { name: 'แจ้งเตือน' })
  const rows = within(box).getAllByRole('link').filter((a) => a.classList.contains('aitem'))
  expect(rows.map((r) => r.querySelector('.rt')?.textContent)).toEqual(['น้ำร้อนเกิน', 'น้ำอุ่นกว่าปกติ', 'ไฟตก'])
  expect(rows[0]).toHaveAttribute('href', '/alerts/c1')
  expect(within(box).getByRole('link', { name: /ดูทั้งหมด/ })).toHaveAttribute('href', '/alerts')
})

test.each<Layout>(['phone', 'desk'])('no pond: ยังไม่มีบ่อในบัญชีนี้ with the shop to call and a retry (%s)', async (layout) => {
  const tb = createFakeTb({ ponds: [], shop: { name: 'ร้านปลาสวย', phone: '021234567' } })
  const { router } = renderApp(tb, '/pond', { layout })
  expect(await screen.findByText(phrase('ยังไม่มีบ่อในบัญชีนี้'))).toBeInTheDocument()
  expect(screen.getByText('บัญชี')).toBeInTheDocument()
  expect(screen.getByText('somchai@gmail.com')).toBeInTheDocument()
  expect(screen.getByText('ร้านที่ติดตั้ง')).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'ติดต่อเลย' })).toHaveAttribute('href', '/settings/contact')
  // the shop adds a pond; ดูอีกครั้ง reads the list again and opens it
  tb.ponds = [{ id: 'p9', name: 'fishpump-000009', label: 'บ่อใหม่' }]
  tb.snapshots.p9 = okSnapshot(NOW)
  await userEvent.click(screen.getByRole('button', { name: 'ดูอีกครั้ง' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p9'))
})

test('no pond: ออกจากระบบ signs out', async () => {
  const tb = createFakeTb({ ponds: [] })
  const out = vi.spyOn(tb, 'logout')
  renderApp(tb, '/pond', { layout: 'phone' })
  await userEvent.click(await screen.findByRole('button', { name: 'ออกจากระบบ' }))
  expect(out).toHaveBeenCalled()
})

test('pond list fails: Note bad and ลองใหม่', async () => {
  const tb = twoPonds()
  const spy = vi.spyOn(tb, 'listPonds').mockRejectedValue(new Error('502'))
  const { router } = renderApp(tb, '/pond', { layout: 'phone' })
  expect(await screen.findByText(phrase('โหลดข้อมูลไม่สำเร็จ'), {}, { timeout: 4000 })).toBeInTheDocument()
  spy.mockRestore()
  await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p2'))
})

test('useOtherPondDanger names the first other pond in danger, never the one open', async () => {
  const tb = twoPonds()
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <TbProvider client={tb}>
        <SessionProvider>{children}</SessionProvider>
      </TbProvider>
    </QueryClientProvider>
  )
  const { result, rerender } = renderHook(({ id }) => useOtherPondDanger(id), { wrapper, initialProps: { id: 'p1' } })
  await waitFor(() => expect(result.current).toEqual({ id: 'p2', name: 'บ่อ ข' }))
  act(() => rerender({ id: 'p2' }))
  expect(result.current).toBeNull()
})
