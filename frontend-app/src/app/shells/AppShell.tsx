import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { Role } from '@/domain/permissions'
import { useLayout } from '@/app/layout'
import { AppBar } from '@/ui/AppBar'
import { BottomNav } from '@/ui/BottomNav'
import { SideNav, SideRail, type NavItemProps } from '@/ui/SideNav'
import { ToastHost, useToast } from '@/ui/Toast'
import { TopBar } from '@/ui/TopBar'
import type { NavTab } from './nav'

const MAIN_ID = 'main-content'

/** The tab the path belongs to: the longest `to` that is the path or one of its parents, so /shop is not current on /shop/customers. */
function currentTab(tabs: NavTab[], pathname: string): NavTab | undefined {
  return tabs
    .filter((t) => pathname === t.to || pathname.startsWith(`${t.to}/`))
    .sort((a, b) => b.to.length - a.to.length)[0]
}

/** Doc 2 7.4. Phone: AppBar + content + BottomNav (a `form` page has no BottomNav; its SaveBar is in the content).
 *  Narrow (768-1023): SideRail + TopBar. Desk: SideNav + TopBar. Its main area is the only scroll area on the page.
 *  An `ownerOnly` tab is locked for a technician: a lock, and a press shows a toast instead of going there (doc 3 3.1). */
export function AppShell({ kind, tabs, form = false, title, role, children }: {
  kind: 'customer' | 'shop'
  tabs: NavTab[]
  form?: boolean
  title: string
  role?: Role
  children: ReactNode
}) {
  return (
    <ToastHost>
      <Body kind={kind} tabs={tabs} form={form} title={title} role={role}>{children}</Body>
    </ToastHost>
  )
}

function Body({ kind, tabs, form, title, role, children }: {
  kind: 'customer' | 'shop'
  tabs: NavTab[]
  form: boolean
  title: string
  role?: Role
  children: ReactNode
}) {
  const layout = useLayout()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const toast = useToast()
  const current = currentTab(tabs, pathname)

  const locked = (t: NavTab) => !!t.ownerOnly && role === 'technician'
  const go = (t: NavTab) => (locked(t) ? toast.show('เฉพาะเจ้าของร้าน') : navigate(t.to))
  const items: NavItemProps[] = tabs.map((t) => ({
    icon: t.icon,
    text: t.label,
    current: t === current,
    count: t.badge,
    locked: locked(t),
    onClick: () => go(t),
  }))

  const main = (
    <main id={MAIN_ID} className="shmain" tabIndex={-1}>
      {children}
    </main>
  )

  return (
    <div className="shell" data-kind={kind}>
      <a
        className="skip"
        href={`#${MAIN_ID}`}
        onClick={(e) => {
          // focus moves even when the address does not change
          e.preventDefault()
          document.getElementById(MAIN_ID)?.focus()
        }}
      >
        ข้ามไปเนื้อหา
      </a>
      {layout === 'phone' ? (
        <>
          <AppBar title={title} />
          {main}
          {!form && (
            <BottomNav
              tabs={tabs.map((t) => ({ key: t.to, text: t.label, icon: t.icon, count: t.badge, locked: locked(t) }))}
              current={current?.to ?? ''}
              onChange={(key) => {
                const t = tabs.find((x) => x.to === key)
                if (t) go(t)
              }}
            />
          )}
        </>
      ) : (
        <>
          {layout === 'desk' ? <SideNav brand="FishPump" sections={[{ items }]} /> : <SideRail items={items} />}
          <div className="shcol">
            <TopBar crumbs={[{ text: title }]} />
            {main}
          </div>
        </>
      )}
    </div>
  )
}
