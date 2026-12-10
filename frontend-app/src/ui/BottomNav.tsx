import { Link } from 'react-router'
import { useUnackedCount } from '@/alerts/useAlerts'
import { useSession } from '@/app/session'
import { Icon, type IconName } from './Icon'

export type NavTab = 'pond' | 'graph' | 'alerts' | 'settings'

const TABS: Array<{ id: NavTab; to: string; label: string; icon: IconName }> = [
  { id: 'pond', to: '/pond', label: 'บ่อ', icon: 'drop' },
  { id: 'graph', to: '/graph', label: 'กราฟ', icon: 'chart' },
  { id: 'alerts', to: '/alerts', label: 'แจ้งเตือน', icon: 'bell' },
  { id: 'settings', to: '/settings', label: 'ตั้งค่า', icon: 'gear' },
]

/** The tabs of shop staff (owner and technician): the same bar on every screen, shop or pond (bench 2026-12-04). */
export type StaffTab = 'overview' | 'ponds' | 'customers' | 'alerts' | 'settings'

const STAFF_TABS: Array<{ id: StaffTab; to: string; label: string; icon: IconName }> = [
  { id: 'overview', to: '/shop', label: 'ภาพรวม', icon: 'grid' },
  { id: 'ponds', to: '/shop/ponds', label: 'บ่อ', icon: 'drop' },
  { id: 'customers', to: '/shop/customers', label: 'ลูกค้า', icon: 'users' },
  { id: 'alerts', to: '/alerts', label: 'แจ้งเตือน', icon: 'bell' },
  { id: 'settings', to: '/settings', label: 'ตั้งค่า', icon: 'gear' },
]

/** where a pond screen sits in the staff bar; the graph has no tab of its own */
const STAFF_OF: Record<NavTab, StaffTab | null> = { pond: 'ponds', graph: null, alerts: 'alerts', settings: 'settings' }

/** The menu of every screen: the alerts tab counts the unacknowledged alarms of all ponds. */
export function BottomNav({ current }: { current: NavTab }) {
  const { role } = useSession()
  const badge = useUnackedCount()
  if (role === 'owner' || role === 'technician') return <StaffNavView current={STAFF_OF[current]} badge={badge} />
  return <BottomNavView current={current} badge={badge} />
}

/** The staff bar, for the shop screens (null: no tab is the current one, e.g. firmware). */
export function StaffNav({ current }: { current: StaffTab | null }) {
  return <StaffNavView current={current} badge={useUnackedCount()} />
}

function StaffNavView({ current, badge }: { current: StaffTab | null; badge?: number }) {
  return <TabBar label="เมนูเจ้าของกิจการ" tabs={STAFF_TABS} current={current} badge={badge} />
}

/** Floating menu with a word under each icon (spec 8). */
export function BottomNavView({ current, badge }: { current: NavTab; badge?: number }) {
  return <TabBar label="เมนูหลัก" tabs={TABS} current={current} badge={badge} />
}

function TabBar<T extends string>({ label, tabs, current, badge }: {
  label: string
  tabs: Array<{ id: T; to: string; label: string; icon: IconName }>
  current: T | null
  badge?: number
}) {
  return (
    <nav className="tabs" aria-label={label}>
      {tabs.map((t) => {
        const on = t.id === current
        const count = t.id === 'alerts' && badge ? badge : 0
        return (
          <Link
            key={t.id}
            to={t.to}
            className={on ? 'tab on' : 'tab'}
            aria-current={on ? 'page' : undefined}
            aria-label={count ? `${t.label} ${count} เรื่องที่ยังไม่รับทราบ` : undefined}
          >
            <span className="pill">
              <Icon name={t.icon} size={26} />
              {count > 0 && <span className="badge">{count}</span>}
            </span>
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}
