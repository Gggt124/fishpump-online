// Boards จ1 and จ6: the frame of every shop screen. A side menu on a computer, a header and the staff tabs on a phone.
import type { ReactNode } from 'react'
import { Link, Navigate, Outlet } from 'react-router'
import { useUnackedCount } from '@/alerts/useAlerts'
import { useSession } from '@/app/session'
import { StaffNav } from '@/ui/legacy/BottomNav'
import { Icon, type IconName } from '@/ui/legacy/Icon'
import { useWide } from '@/ui/legacy/useWide'

export type ShopPage = 'overview' | 'ponds' | 'customers' | 'firmware' | 'settings'

/** Layout route: customers belong on the pond screens, technicians cannot open the shop settings. */
export function RequireShop({ ownerOnly }: { ownerOnly?: boolean }) {
  const { role } = useSession()
  if (role === null || role === 'customer') return <Navigate to="/pond" replace />
  if (ownerOnly && role !== 'owner') return <Navigate to="/shop" replace />
  return <Outlet />
}

const SIDE: Array<{ page: ShopPage | 'alerts'; to: string; label: string; icon: IconName; ownerOnly?: boolean }> = [
  { page: 'overview', to: '/shop', label: 'ภาพรวม', icon: 'grid' },
  { page: 'ponds', to: '/shop/ponds', label: 'บ่อทั้งหมด', icon: 'drop' },
  { page: 'customers', to: '/shop/customers', label: 'ลูกค้า', icon: 'users' },
  { page: 'alerts', to: '/alerts', label: 'แจ้งเตือน', icon: 'bell' },
  { page: 'firmware', to: '/shop/firmware', label: 'อัปเดตบอร์ด', icon: 'download' },
  { page: 'settings', to: '/shop/settings', label: 'ตั้งค่าร้าน', icon: 'gear', ownerOnly: true },
]

export function ShopShell({ page, title, sub, actions, back, children }: {
  page: ShopPage
  title: string
  sub?: string
  actions?: ReactNode
  back?: { to: string; label: string }
  children: ReactNode
}) {
  const wide = useWide()
  const { role, signOut } = useSession()
  const unacked = useUnackedCount()
  const backLink = back && (
    <Link to={back.to} className="ibtn" aria-label={back.label}><Icon name="chevl" size={22} /></Link>
  )

  if (wide) {
    return (
      <div className="dk">
        <nav className="side" aria-label="เมนูเจ้าของกิจการ">
          <span className="logo">fishpump</span>
          <span className="logo-sub">สำหรับเจ้าของกิจการ</span>
          {SIDE.filter((l) => !l.ownerOnly || role === 'owner').map((l) => {
            const on = l.page === page
            const count = l.page === 'alerts' ? unacked : 0
            return (
              <Link key={l.to} to={l.to} className={on ? 'nav on' : 'nav'} aria-current={on ? 'page' : undefined}>
                <Icon name={l.icon} size={22} />
                {l.label}
                {count > 0 && <span className="cnt" aria-label={`${count} เรื่องที่ยังไม่รับทราบ`}>{count}</span>}
              </Link>
            )
          })}
          <button type="button" className="nav" onClick={signOut}><Icon name="logout" size={22} />ออกจากระบบ</button>
        </nav>
        <main className="main">
          <div className="phd">
            <div style={{ flex: '1 1 300px' }}>
              {backLink}
              <h1>{title}</h1>
              {sub && <p>{sub}</p>}
            </div>
            {actions}
          </div>
          {children}
        </main>
      </div>
    )
  }
  return (
    <>
      <header className="top">
        {backLink}
        <div className="nm"><b>{title}</b>{sub && <small>{sub}</small>}</div>
        {actions}
      </header>
      <main className="body">{children}</main>
      <StaffNav current={page === 'overview' || page === 'ponds' || page === 'customers' ? page : null} />
    </>
  )
}
