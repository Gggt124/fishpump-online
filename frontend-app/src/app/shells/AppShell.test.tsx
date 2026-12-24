import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { axe } from 'vitest-axe'
import { describe, expect, it } from 'vitest'
import { FRoot } from '@/app/FRoot'
import type { Layout } from '@/app/layout'
import type { Role } from '@/domain/permissions'
import type { NavStyle } from '@/settings/display'
import { DisplayProvider } from '@/settings/useDisplay'
import { TbProvider } from '@/tb/context'
import { createFakeTb, CUSTOMER } from '@/test/fakeTb'
import { AppShell } from './AppShell'
import { CUSTOMER_TABS, SHOP_TABS, type NavTab } from './nav'
import { ShellProvider, useShell } from './ShellContext'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function setup(opts: {
  layout: Layout
  path?: string
  form?: boolean
  tabs?: NavTab[]
  kind?: 'customer' | 'shop'
  role?: Role
}) {
  const { layout, path = '/pond', form, tabs = CUSTOMER_TABS, kind = 'customer', role } = opts
  const router = createMemoryRouter(
    [{ path: '*', element: (
      <FRoot theme="light" motion forceLayout={layout}>
        <ShellProvider kind={kind} tabs={tabs} role={role}>
          <AppShell kind={kind} tabs={tabs} form={form} title="ภาพรวม" role={role}>
            <button>ในเนื้อหา</button>
            <Where />
          </AppShell>
        </ShellProvider>
      </FRoot>
    ) }],
    { initialEntries: [path] },
  )
  return { router, ...render(<RouterProvider router={router} />) }
}

describe('nav tabs', () => {
  it('customer and shop tabs are the ones in doc 3 4.3', () => {
    expect(CUSTOMER_TABS.map((t) => [t.label, t.to])).toEqual([['บ่อ', '/pond'], ['กราฟ', '/graph'], ['แจ้งเตือน', '/alerts'], ['ตั้งค่า', '/settings']])
    expect(SHOP_TABS.map((t) => [t.label, t.to])).toEqual([['บ่อ', '/shop'], ['ลูกค้า', '/shop/customers'], ['แจ้งเตือน', '/shop/alerts'], ['ตั้งค่า', '/shop/settings']])
  })
})

describe('AppShell layouts', () => {
  it('phone shows BottomNav with 4 tabs, desk shows SideNav, narrow shows SideRail', () => {
    const phone = setup({ layout: 'phone' })
    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    expect(nav.className).toContain('nav')
    expect(within(nav).getAllByRole('button')).toHaveLength(4)
    expect(phone.container.querySelector('.sb, .rail')).toBeNull()
    phone.unmount()

    const desk = setup({ layout: 'desk' })
    expect(desk.container.querySelector('.sb')).not.toBeNull()
    expect(desk.container.querySelector('.rail')).toBeNull()
    expect(desk.container.querySelector('.nav')).toBeNull()
    expect(desk.container.querySelector('.top')).not.toBeNull()
    desk.unmount()

    const narrow = setup({ layout: 'narrow' })
    expect(narrow.container.querySelector('.rail')).not.toBeNull()
    expect(narrow.container.querySelector('.sb')).toBeNull()
    expect(narrow.container.querySelector('.top')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'กราฟ' })).toBeInTheDocument()
  })

  it('phone has the AppBar with the title; computer has the title in the TopBar', () => {
    const phone = setup({ layout: 'phone' })
    expect(screen.getByRole('heading', { level: 1, name: 'ภาพรวม' })).toBeInTheDocument()
    phone.unmount()
    setup({ layout: 'desk' })
    expect(screen.getByRole('banner')).toHaveTextContent('ภาพรวม')
  })

  it('phone AppBar shows rounded-square Avatar for account and outline bell without tone class', () => {
    const router = createMemoryRouter(
      [{ path: '*', element: (
        <FRoot theme="light" motion forceLayout="phone">
          <ShellProvider kind="customer" tabs={CUSTOMER_TABS}>
            <AppShell
              kind="customer"
              tabs={CUSTOMER_TABS}
              title="บ่อหลังบ้าน"
              account={{ name: 'สมชาย', onClick: () => {} }}
              bell={{ count: 1, onClick: () => {}, expanded: false }}
            >
              <p>เนื้อหา</p>
            </AppShell>
          </ShellProvider>
        </FRoot>
      ) }],
      { initialEntries: ['/pond'] },
    )
    render(<RouterProvider router={router} />)
    const acct = screen.getByRole('button', { name: 'บัญชีของฉัน (สมชาย)' })
    expect(acct.querySelector('.av.s32')).toHaveTextContent('ส')
    const bell = screen.getByRole('button', { name: /แจ้งเตือน 1 เรื่องใหม่/ })
    expect(bell.querySelector('svg')).not.toHaveClass('t-blue')
  })

  it('computer, as the board: a เมนู heading, extra sidebar sections (บ่อของฉัน), a sidebar footer, crumbs and search', () => {
    const router = createMemoryRouter(
      [{ path: '*', element: (
        <FRoot theme="light" motion forceLayout="desk">
          <ShellProvider kind="customer" tabs={CUSTOMER_TABS}>
            <AppShell
              kind="customer"
              tabs={CUSTOMER_TABS}
              title="บ่อหลังบ้าน"
              crumbs={[{ text: 'บ่อของฉัน', onClick: () => {} }, { text: 'บ่อหลังบ้าน' }]}
              search={{ label: 'ค้นหา', value: '', onChange: () => {}, onClear: () => {}, placeholder: 'ค้นหา', shortcut: 'Ctrl K' }}
              navSections={[{ title: 'บ่อของฉัน', count: 1, items: [{ icon: 'ok', tone: 'guard', text: 'บ่อหน้าบ้าน', detail: 'ทุกค่าปกติ', onClick: () => {} }] }]}
              navFooter={<button>ร้านปลาคาร์ฟ</button>}
            >
              <p>เนื้อหา</p>
            </AppShell>
          </ShellProvider>
        </FRoot>
      ) }],
      { initialEntries: ['/pond'] },
    )
    render(<RouterProvider router={router} />)
    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    expect(within(nav).getByText('เมนู')).toBeInTheDocument()
    expect(within(nav).getByText('บ่อของฉัน')).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: /บ่อหน้าบ้าน.*ทุกค่าปกติ/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ร้านปลาคาร์ฟ' })).toBeInTheDocument()
    const top = screen.getByRole('banner')
    expect(within(top).getByRole('button', { name: 'บ่อของฉัน' })).toBeInTheDocument()
    expect(within(top).getByRole('searchbox', { name: 'ค้นหา' })).toBeInTheDocument()
  })

  it('narrow: railPonds become pond buttons on the SideRail (doc 2 7.5)', async () => {
    const picked: string[] = []
    const router = createMemoryRouter(
      [{ path: '*', element: (
        <FRoot theme="light" motion forceLayout="narrow">
          <ShellProvider kind="customer" tabs={CUSTOMER_TABS}>
            <AppShell
              kind="customer"
              tabs={CUSTOMER_TABS}
              title="บ่อหลังบ้าน"
              railPonds={[
                { name: 'บ่อหลังบ้าน', level: 'bad', onClick: () => picked.push('back') },
                { name: 'บ่อหน้าบ้าน', level: 'ok', onClick: () => picked.push('front') },
              ]}
            >
              <p>เนื้อหา</p>
            </AppShell>
          </ShellProvider>
        </FRoot>
      ) }],
      { initialEntries: ['/pond'] },
    )
    const { container } = render(<RouterProvider router={router} />)
    expect(container.querySelectorAll('.rail .rpd .ri')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'บ่อหน้าบ้าน' }))
    expect(picked).toEqual(['front'])
  })

  it('the frames pass the shell value on: sections, footer and rail ponds set once in ShellProvider', () => {
    function Page() {
      const shell = useShell()
      return <AppShell {...shell} title="บ่อ"><p>เนื้อหา</p></AppShell>
    }
    const value = {
      navSections: [{ title: 'บ่อของฉัน', items: [{ icon: 'ok' as const, tone: 'guard' as const, text: 'บ่อหน้าบ้าน', detail: 'ปกติ', onClick: () => {} }] }],
      navFooter: <button>ร้านปลาสวย</button>,
      railPonds: [{ name: 'บ่อหน้าบ้าน', level: 'ok' as const, onClick: () => {} }],
    }
    const make = (layout: Layout) =>
      createMemoryRouter(
        [{ path: '*', element: (
          <FRoot theme="light" motion forceLayout={layout}>
            <ShellProvider kind="customer" tabs={CUSTOMER_TABS} {...value}>
              <Page />
            </ShellProvider>
          </FRoot>
        ) }],
        { initialEntries: ['/pond'] },
      )
    const desk = render(<RouterProvider router={make('desk')} />)
    expect(screen.getByText('บ่อของฉัน')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ร้านปลาสวย' })).toBeInTheDocument()
    desk.unmount()
    const narrow = render(<RouterProvider router={make('narrow')} />)
    expect(narrow.container.querySelectorAll('.rail .rpd .ri')).toHaveLength(1)
  })

  it('form hides BottomNav on phone', () => {
    setup({ layout: 'phone', form: true })
    expect(screen.queryByRole('navigation', { name: 'เมนู' })).toBeNull()
    expect(screen.getByRole('button', { name: 'ในเนื้อหา' })).toBeInTheDocument()
  })

  it('form keeps the side menu on the computer', () => {
    setup({ layout: 'desk', form: true })
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBeInTheDocument()
  })

  it('the shell is the one scroll area: main scrolls, the shell clips', () => {
    const css = readFileSync('src/styles/f/shell.css', 'utf8')
    expect(css).toMatch(/\.f \.shell\s*\{[^}]*overflow:\s*hidden/)
    expect(css).toMatch(/\.f \.shmain\s*\{[^}]*overflow-y:\s*auto/)
  })
})

describe('AppShell navigation', () => {
  it.each<Layout>(['phone', 'narrow', 'desk'])('the active tab has aria-current=page (%s)', (layout) => {
    setup({ layout, path: '/graph' })
    expect(screen.getByRole('button', { name: 'กราฟ' })).toHaveAttribute('aria-current', 'page')
    // the computer menu calls the first customer tab ภาพรวม, as the board does
    expect(screen.getByRole('button', { name: layout === 'desk' ? 'ภาพรวม' : 'บ่อ' })).not.toHaveAttribute('aria-current')
  })

  it('a deeper path keeps its tab current, and /shop is not current on /shop/customers', () => {
    setup({ layout: 'phone', path: '/shop/customers/7', tabs: SHOP_TABS, kind: 'shop' })
    expect(screen.getByRole('button', { name: 'ลูกค้า' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'บ่อ' })).not.toHaveAttribute('aria-current')
  })

  it('pressing a tab navigates', async () => {
    setup({ layout: 'phone' })
    await userEvent.click(screen.getByRole('button', { name: 'ตั้งค่า' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/settings')
    expect(screen.getByRole('button', { name: 'ตั้งค่า' })).toHaveAttribute('aria-current', 'page')
  })

  it('skip link is the first Tab stop and moves focus to main', async () => {
    setup({ layout: 'phone' })
    await userEvent.tab()
    const skip = screen.getByRole('link', { name: 'ข้ามไปเนื้อหา' })
    expect(skip).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it.each<Layout>(['narrow', 'desk'])('skip link comes first on %s too', async (layout) => {
    setup({ layout })
    await userEvent.tab()
    expect(screen.getByRole('link', { name: 'ข้ามไปเนื้อหา' })).toHaveFocus()
  })

  it('SideRail items show their name on hover/focus (tooltip-bg)', async () => {
    const { container } = setup({ layout: 'narrow' })
    const btn = screen.getByRole('button', { name: 'กราฟ' })
    expect(btn.querySelector('.tip')).toHaveTextContent('กราฟ')
    const css = readFileSync('src/styles/f/shell.css', 'utf8')
    expect(css).toMatch(/\.f \.rail \.tip\s*\{[^}]*var\(--tooltip-bg\)/)
    expect(css).toMatch(/\.ri:hover \.tip/)
    expect(css).toMatch(/\.ri:focus-visible \.tip/)
    await userEvent.tab()
    await userEvent.tab()
    expect(container.querySelector('.rail')).toContainElement(document.activeElement as HTMLElement)
  })
})

describe('ownerOnly tab', () => {
  const tabs: NavTab[] = [...SHOP_TABS.slice(0, 3), { ...SHOP_TABS[3], ownerOnly: true }]

  it('shows a lock for a technician and a toast on press, never navigates', async () => {
    setup({ layout: 'phone', path: '/shop', tabs, kind: 'shop', role: 'technician' })
    const tab = screen.getByRole('button', { name: /ตั้งค่า.*เฉพาะเจ้าของร้าน/ })
    await userEvent.click(tab)
    expect(await screen.findByText((_, el) => !!el?.matches('.toast .tx') && el.textContent === 'เฉพาะเจ้าของร้าน')).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/shop$/)
  })

  it('the lock is the same on the side menu', async () => {
    setup({ layout: 'desk', path: '/shop', tabs, kind: 'shop', role: 'technician' })
    await userEvent.click(screen.getByRole('button', { name: /ตั้งค่า.*เฉพาะเจ้าของร้าน/ }))
    expect(await screen.findByText((_, el) => !!el?.matches('.toast .tx') && el.textContent === 'เฉพาะเจ้าของร้าน')).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/shop$/)
  })

  it('an owner, or no role, gets no lock and navigates', async () => {
    const owner = setup({ layout: 'phone', path: '/shop', tabs, kind: 'shop', role: 'owner' })
    await userEvent.click(screen.getByRole('button', { name: 'ตั้งค่า' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/shop/settings')
    owner.unmount()
    setup({ layout: 'phone', path: '/shop', tabs, kind: 'shop' })
    expect(screen.getByRole('button', { name: 'ตั้งค่า' })).toBeInTheDocument()
  })
})

describe('ShellContext', () => {
  it('useShell returns what the provider gave and throws outside it', () => {
    function Probe() {
      const s = useShell()
      return <p>{`${s.kind}|${s.tabs.length}|${s.role ?? 'none'}`}</p>
    }
    render(<ShellProvider kind="shop" tabs={SHOP_TABS} role="owner"><Probe /></ShellProvider>)
    expect(screen.getByText('shop|4|owner')).toBeInTheDocument()
    const err = console.error
    console.error = () => undefined
    expect(() => render(<Probe />)).toThrow(/ShellProvider/)
    console.error = err
  })
})

describe('AppShell a11y', () => {
  it.each<Layout>(['phone', 'narrow', 'desk'])('passes axe (%s)', async (layout) => {
    const { container } = setup({ layout })
    expect(await axe(container)).toHaveNoViolations()
  })
})

async function setupWithNavStyle(
  navStyle: NavStyle,
  opts: {
    layout: Layout
    path?: string
    form?: boolean
    onBack?: () => void
    account?: { name: string; onClick: () => void }
  },
) {
  const { layout, path = '/pond', form, onBack, account } = opts
  const tb = createFakeTb({ user: CUSTOMER })
  tb.settings = { fishpump: { navStyle } }
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [{ path: '*', element: (
      <QueryClientProvider client={qc}>
        <TbProvider client={tb}>
          <DisplayProvider>
            <FRoot theme="light" motion forceLayout={layout}>
              <ShellProvider kind="customer" tabs={CUSTOMER_TABS}>
                <AppShell kind="customer" tabs={CUSTOMER_TABS} form={form} title="ภาพรวม" onBack={onBack} account={account}>
                  <button>ในเนื้อหา</button>
                  <Where />
                </AppShell>
              </ShellProvider>
            </FRoot>
          </DisplayProvider>
        </TbProvider>
      </QueryClientProvider>
    ) }],
    { initialEntries: [path] },
  )
  const view = render(<RouterProvider router={router} />)
  if (layout === 'phone') {
    await waitFor(() => expect(view.container.querySelector('.shell')).toHaveAttribute('data-nav', navStyle))
  } else {
    await waitFor(() => expect(view.container.querySelector('.shell')).toBeInTheDocument())
  }
  return { router, ...view }
}

describe('AppShell mobile navStyle modes', () => {
  it('floating mode sets data-nav="floating" and renders floating BottomNav', async () => {
    const { container } = await setupWithNavStyle('floating', { layout: 'phone' })
    expect(container.querySelector('.shell')).toHaveAttribute('data-nav', 'floating')
    expect(container.querySelector('.nav')).not.toBeNull()
    expect(container.querySelector('.ttabs')).toBeNull()
    expect(screen.queryByRole('button', { name: 'เปิดเมนู' })).toBeNull()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('top mode sets data-nav="top", renders TopTabs, and hides BottomNav', async () => {
    const { container } = await setupWithNavStyle('top', { layout: 'phone' })
    expect(container.querySelector('.shell')).toHaveAttribute('data-nav', 'top')
    expect(container.querySelector('.ttabs')).not.toBeNull()
    expect(container.querySelector('.nav')).toBeNull()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('drawer mode shows ☰ on top-level page, opens left Drawer, navigates and closes on select, and passes axe', async () => {
    const { container } = await setupWithNavStyle('drawer', {
      layout: 'phone',
      account: { name: 'สมชาย', onClick: () => {} },
    })
    expect(container.querySelector('.shell')).toHaveAttribute('data-nav', 'drawer')
    expect(container.querySelector('.nav, .ttabs')).toBeNull()
    const menuBtn = screen.getByRole('button', { name: 'เปิดเมนู' })
    await userEvent.click(menuBtn)
    const dlg = await screen.findByRole('dialog', { name: 'Drum filter' })
    expect(dlg).toHaveAttribute('data-side', 'left')
    expect(within(dlg).getByRole('button', { name: /สมชาย/ })).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
    await userEvent.click(within(dlg).getByRole('button', { name: 'กราฟ' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/graph')
    expect(screen.queryByRole('dialog', { name: 'Drum filter' })).toBeNull()
  })

  it('drawer mode keeps < back button on deep pages with onBack', async () => {
    await setupWithNavStyle('drawer', { layout: 'phone', onBack: () => {} })
    expect(screen.getByRole('button', { name: 'กลับ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'เปิดเมนู' })).toBeNull()
  })

  it('form hides floating pill, top tabs, and menu button on phone', async () => {
    for (const style of ['floating', 'top', 'drawer'] as const) {
      const { container, unmount } = await setupWithNavStyle(style, { layout: 'phone', form: true })
      expect(container.querySelector('.nav, .ttabs')).toBeNull()
      expect(screen.queryByRole('button', { name: 'เปิดเมนู' })).toBeNull()
      unmount()
    }
  })

  it('desk and narrow ignore navStyle and keep SideNav / SideRail', async () => {
    const desk = await setupWithNavStyle('top', { layout: 'desk' })
    expect(desk.container.querySelector('.sb')).not.toBeNull()
    expect(desk.container.querySelector('.ttabs')).toBeNull()
    desk.unmount()

    const narrow = await setupWithNavStyle('drawer', { layout: 'narrow' })
    expect(narrow.container.querySelector('.rail')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'เปิดเมนู' })).toBeNull()
  })
})
