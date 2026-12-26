import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { FRoot } from '@/app/FRoot'
import { PageFrame } from '@/app/frames'
import { setViewportWidth } from '@/test/setup'
import { CUSTOMER_TABS } from './nav'
import { PersistentShellLayout, useRegisterShellChrome } from './ShellChromeContext'
import { ShellProvider } from './ShellContext'

afterEach(() => setViewportWidth(0))

function DemoPage({ title, subtitle, form, to, label }: { title: string; subtitle?: string; form?: boolean; to?: string; label?: string }) {
  const navigate = useNavigate()
  useRegisterShellChrome({ title, subtitle, form, onBack: form ? () => navigate(-1) : undefined })
  return (
    <div>
      <p>{`page:${title}`}</p>
      {to && <button type="button" onClick={() => navigate(to)}>{label ?? 'go'}</button>}
    </div>
  )
}

function mountShell(initialEntries: string[], width = 390) {
  setViewportWidth(width)
  const router = createMemoryRouter(
    [
      {
        element: (
          <FRoot theme="light" motion>
            <ShellProvider kind="customer" tabs={CUSTOMER_TABS}>
              <PersistentShellLayout />
            </ShellProvider>
          </FRoot>
        ),
        children: [
          { path: '/pond', element: <DemoPage title="บ่อ 1" to="/graph" label="ไปกราฟ" /> },
          { path: '/pond/:id', element: <DemoPage title="บ่อ" to="/pond/p1/pump" label="ไปปั๊ม" /> },
          { path: '/pond/:id/pump', element: <DemoPage title="ปั๊มน้ำ" to="/pond/p1" label="กลับบ่อ" /> },
          { path: '/graph', element: <DemoPage title="กราฟ" to="/alerts" label="ไปแจ้งเตือน" /> },
          { path: '/alerts', element: <DemoPage title="แจ้งเตือน" to="/settings/d1/safe" label="ไปฟอร์ม" /> },
          { path: '/settings/:id/safe', element: <DemoPage title="ช่วงปกติของน้ำ" form /> },
        ],
      },
    ],
    { initialEntries },
  )
  return { router, ...render(<RouterProvider router={router} />) }
}

describe('PersistentShellLayout', () => {
  it('keeps the exact same BottomNav DOM element across tab switches and updates title', async () => {
    const user = userEvent.setup()
    mountShell(['/pond'])
    const navBefore = screen.getByRole('navigation', { name: 'เมนู' })
    expect(screen.getByRole('heading', { level: 1, name: 'บ่อ 1' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'ไปกราฟ' }))
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBe(navBefore)
    expect(screen.getByRole('heading', { level: 1, name: 'กราฟ' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'ไปแจ้งเตือน' }))
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBe(navBefore)
    expect(screen.getByRole('heading', { level: 1, name: 'แจ้งเตือน' })).toBeInTheDocument()
  })

  it('hides BottomNav immediately on form pages and restores it on back', async () => {
    const user = userEvent.setup()
    mountShell(['/alerts'])
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'ไปฟอร์ม' }))
    expect(screen.queryByRole('navigation', { name: 'เมนู' })).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'ช่วงปกติของน้ำ' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'กลับ' }))
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBeInTheDocument()
  })

  it('restores scrollTop on tab switch, resets to 0 on phone drill-in PUSH, and restores on POP', async () => {
    const user = userEvent.setup()
    setViewportWidth(390)
    const tabs = CUSTOMER_TABS.map((t) => (t.to === '/pond' ? { ...t, to: '/pond/p1', also: ['/pond'] } : t))
    const router = createMemoryRouter(
      [
        {
          element: (
            <FRoot theme="light" motion>
              <ShellProvider kind="customer" tabs={tabs}>
                <PersistentShellLayout />
              </ShellProvider>
            </FRoot>
          ),
          children: [
            { path: '/pond/:id', element: <DemoPage title="บ่อ" to="/pond/p1/pump" label="ไปปั๊ม" /> },
            { path: '/pond/:id/pump', element: <DemoPage title="ปั๊มน้ำ" to="/pond/p1" label="กลับบ่อ" /> },
            { path: '/graph', element: <DemoPage title="กราฟ" to="/alerts" label="ไปแจ้งเตือน" /> },
            { path: '/alerts', element: <DemoPage title="แจ้งเตือน" /> },
          ],
        },
      ],
      { initialEntries: ['/pond/p1'] },
    )
    render(<RouterProvider router={router} />)
    const main = document.getElementById('main-content')!
    main.scrollTop = 240
    fireEvent.scroll(main)

    // Switch tab to /graph -> restores /graph saved scroll (0)
    await user.click(screen.getByRole('button', { name: 'กราฟ' }))
    expect(main.scrollTop).toBe(0)
    main.scrollTop = 180
    fireEvent.scroll(main)

    // Switch back to /pond/p1 -> restores 240
    await user.click(screen.getByRole('button', { name: 'บ่อ' }))
    expect(main.scrollTop).toBe(240)

    // Drill into /pond/p1/pump (PUSH, deeper same section) -> resets to 0
    await user.click(screen.getByRole('button', { name: 'ไปปั๊ม' }))
    expect(main.scrollTop).toBe(0)

    // Back (POP) -> restores 240
    await act(async () => {
      await router.navigate(-1)
    })
    expect(router.state.location.pathname).toBe('/pond/p1')
    expect(main.scrollTop).toBe(240)
  })

  it('preserves scrollTop and does not re-animate stage on desktop DetailHost child route', async () => {
    const { router } = mountShell(['/pond/p1'], 1280)
    const main = document.getElementById('main-content')!
    const stageBefore = main.firstElementChild
    main.scrollTop = 320
    fireEvent.scroll(main)

    await act(async () => {
      await router.navigate('/pond/p1/pump')
    })
    expect(main.scrollTop).toBe(320)
    expect(main.firstElementChild).toBe(stageBefore)
  })

  it('standalone PageFrame outside PersistentShellLayout still renders AppShell inline', () => {
    setViewportWidth(390)
    const router = createMemoryRouter([
      {
        element: (
          <FRoot theme="light" motion={false}>
            <ShellProvider kind="customer" tabs={CUSTOMER_TABS}>
              <PageFrame title="เดี่ยว"><p>solo</p></PageFrame>
            </ShellProvider>
          </FRoot>
        ),
        path: '/',
      },
    ])
    render(<RouterProvider router={router} />)
    expect(screen.getByRole('heading', { level: 1, name: 'เดี่ยว' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBeInTheDocument()
  })

  it('uses rm-push/rm-pop slide transitions between /shop and /shop/pond/:id on phone', async () => {
    const user = userEvent.setup()
    setViewportWidth(390)
    const router = createMemoryRouter(
      [
        {
          element: (
            <FRoot theme="light" motion>
              <ShellProvider kind="shop" tabs={CUSTOMER_TABS}>
                <PersistentShellLayout />
              </ShellProvider>
            </FRoot>
          ),
          children: [
            { path: '/shop', element: <DemoPage title="บ่อ" to="/shop/pond/d1" label="เปิดบ่อ" /> },
            { path: '/shop/pond/:id', element: <DemoPage title="บ่อหน้าบ้าน" to="/shop" label="กลับรวมบ่อ" /> },
          ],
        },
      ],
      { initialEntries: ['/shop'] },
    )
    render(<RouterProvider router={router} />)
    const main = document.getElementById('main-content')!

    await user.click(screen.getByRole('button', { name: 'เปิดบ่อ' }))
    expect(main.firstElementChild).toHaveClass('rm-push')

    await user.click(screen.getByRole('button', { name: 'กลับรวมบ่อ' }))
    expect(main.firstElementChild).toHaveClass('rm-pop')
  })

  it('shell.css uses transform on BottomNav .pill, scrollbar-gutter: stable, and .rm-* keyframes', () => {
    const css = readFileSync('src/styles/f/shell.css', 'utf8')
    expect(css).toMatch(/\.f \.shmain\s*\{[^}]*scrollbar-gutter:\s*stable/)
    expect(css).toMatch(/\.f \.pill\s*\{[^}]*transform:\s*translateX\(calc\(var\(--i, 0\) \* 100%\)\)/)
    expect(css).toMatch(/\.f \.pill::before/)
    expect(css).toMatch(/\.f \.rm-fade/)
    expect(css).toMatch(/\.f \.rm-push/)
    expect(css).toMatch(/\.f \.rm-pop/)
  })
})
