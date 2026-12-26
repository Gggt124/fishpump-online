import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { FRoot } from '@/app/FRoot'
import { SessionProvider } from '@/app/session'
import { useUnsavedGuard } from '@/app/unsaved'
import { TbProvider } from '@/tb/context'
import { createFakeTb, CUSTOMER, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { setViewportWidth } from '@/test/setup'
import { render } from '@testing-library/react'
import { ImpersonationBar } from './ImpersonationBar'

const META = {
  userId: 'u1',
  customerId: 'c1',
  label: 'คุณสมชาย',
  email: 'somchai@gmail.com',
  returnTo: '/shop/customers/c1',
}

function makeImpTb(ponds = [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน' }]) {
  const tb = createFakeTb({ user: CUSTOMER, ponds })
  tb.impersonationMeta = META
  tb.ownerAfterExit = OWNER
  return tb
}

function DirtyProbe() {
  const guard = useUnsavedGuard(true, async () => ({ ok: true }))
  return <div>{guard.dialog}</div>
}

describe('ImpersonationBar', () => {
  test('renders nothing when not impersonating', async () => {
    const tb = createFakeTb({ user: CUSTOMER })
    renderApp(tb, '/settings', { layout: 'desk' })
    await screen.findByRole('heading', { level: 1, name: 'ตั้งค่า' })
    expect(screen.queryByRole('region', { name: 'โหมดเข้าใช้งานในนามลูกค้า' })).toBeNull()
  })

  test('renders desk and phone copy and exits cleanly back to returnTo', async () => {
    const deskTb = makeImpTb()
    const desk = renderApp(deskTb, '/settings', { layout: 'desk' })
    const bar = await screen.findByRole('region', { name: 'โหมดเข้าใช้งานในนามลูกค้า' })
    expect(bar).toHaveTextContent('กำลังเข้าใช้งานในนาม คุณสมชาย (somchai@gmail.com)')
    await userEvent.click(bar.querySelector('button')!)
    await waitFor(() => expect(desk.router.state.location.pathname).toBe('/shop/customers/c1'))
    expect(deskTb.exitCalls).toBe(1)
    desk.unmount()

    const phoneTb = makeImpTb()
    renderApp(phoneTb, '/settings', { layout: 'phone' })
    const phoneBar = await screen.findByRole('region', { name: 'โหมดเข้าใช้งานในนามลูกค้า' })
    expect(phoneBar).toHaveTextContent('ในนาม คุณสมชาย')
  })

  test('asks for confirmation when a dirty form is mounted before exiting impersonation', async () => {
    const tb = makeImpTb()
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createMemoryRouter(
      [
        {
          path: '/pond/d1',
          element: (
            <SessionProvider>
              <FRoot theme="light" motion={false}>
                <ImpersonationBar />
                <DirtyProbe />
              </FRoot>
            </SessionProvider>
          ),
        },
        { path: '/shop/customers/c1', element: <div>back-at-shop</div> },
      ],
      { initialEntries: ['/pond/d1'] },
    )
    setViewportWidth(1280)
    render(
      <QueryClientProvider client={qc}>
        <TbProvider client={tb}>
          <RouterProvider router={router} />
        </TbProvider>
      </QueryClientProvider>,
    )

    const bar = await screen.findByRole('region', { name: 'โหมดเข้าใช้งานในนามลูกค้า' })
    await userEvent.click(bar.querySelector('button')!)
    const dialog = await screen.findByRole('dialog', { name: 'มีค่าที่ยังไม่ได้บันทึก' })
    expect(dialog).toHaveTextContent('มีค่าที่ยังไม่ได้บันทึก ต้องการทิ้งที่แก้และกลับหน้าร้านไหม?')

    await userEvent.click(screen.getByRole('button', { name: 'แก้ต่อ' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(tb.exitCalls).toBe(0)

    await userEvent.click(bar.querySelector('button')!)
    await userEvent.click(await screen.findByRole('button', { name: 'ทิ้งที่แก้และกลับหน้าร้าน' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/customers/c1'))
    expect(tb.exitCalls).toBe(1)
  })

  test('SettingsScreen hides password change and replaces logout with กลับหน้าร้าน on desk and phone', async () => {
    const desk = renderApp(makeImpTb(), '/settings', { layout: 'desk' })
    await screen.findByRole('heading', { level: 1, name: 'ตั้งค่า' })
    expect(screen.queryByText('เปลี่ยนรหัสผ่าน')).toBeNull()
    expect(screen.queryByText('ออกจากระบบ')).toBeNull()
    await waitFor(() => expect(screen.getAllByRole('button', { name: /กลับหน้าร้าน/ }).length).toBeGreaterThanOrEqual(2))
    desk.unmount()

    renderApp(makeImpTb(), '/settings', { layout: 'phone' })
    await screen.findByRole('heading', { level: 1, name: 'ตั้งค่า' })
    expect(screen.queryByText('เปลี่ยนรหัสผ่าน')).toBeNull()
    expect(screen.queryByText('ออกจากระบบ')).toBeNull()
    await waitFor(() => expect(screen.getAllByRole('button', { name: /กลับหน้าร้าน/ }).length).toBeGreaterThanOrEqual(2))
  })

  test('PasswordScreen shows read-only info note instead of form while impersonating', async () => {
    renderApp(makeImpTb(), '/settings/password', { layout: 'desk' })
    expect(
      await screen.findByText(phrase('เปลี่ยนรหัสผ่านลูกค้าจากโหมดนี้ไม่ได้ ให้ลูกค้าเปลี่ยนเองหรือส่งลิงก์ตั้งรหัสใหม่จากหน้ารายละเอียดลูกค้า')),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('รหัสผ่านตอนนี้')).toBeNull()
  })

  test('PondIndex (NoPond) and GraphScreen (0 ponds) show กลับหน้าร้าน instead of ออกจากระบบ', async () => {
    const p = renderApp(makeImpTb([]), '/pond', { layout: 'phone' })
    expect(await screen.findByText('ยังไม่มีบ่อในบัญชีนี้')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ออกจากระบบ/ })).toBeNull()
    expect(screen.getAllByRole('button', { name: /กลับหน้าร้าน/ }).length).toBeGreaterThanOrEqual(2)
    p.unmount()

    renderApp(makeImpTb([]), '/graph', { layout: 'phone' })
    expect(await screen.findByText('ยังไม่มีบ่อในบัญชีนี้')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ออกจากระบบ/ })).toBeNull()
    expect(screen.getAllByRole('button', { name: /กลับหน้าร้าน/ }).length).toBeGreaterThanOrEqual(3)
  })

  test.each([
    ['phone', 'light'],
    ['phone', 'dark'],
    ['desk', 'light'],
    ['desk', 'dark'],
  ] as const)('has no axe violations on %s %s', async (layout, theme) => {
    setViewportWidth(layout === 'phone' ? 390 : 1280)
    const tb = makeImpTb()
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: (
            <SessionProvider>
              <FRoot theme={theme} motion={false}>
                <ImpersonationBar />
              </FRoot>
            </SessionProvider>
          ),
        },
      ],
      { initialEntries: ['/'] },
    )
    const { container } = render(
      <QueryClientProvider client={qc}>
        <TbProvider client={tb}>
          <RouterProvider router={router} />
        </TbProvider>
      </QueryClientProvider>,
    )
    await screen.findByRole('region', { name: 'โหมดเข้าใช้งานในนามลูกค้า' })
    expect(await axe(container)).toHaveNoViolations()
  })
})
