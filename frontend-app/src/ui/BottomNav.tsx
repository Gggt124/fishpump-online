import { Link } from 'react-router'
import { useUnackedCount } from '@/alerts/useAlerts'
import { useSession } from '@/session'
import { Icon, type IconName } from './Icon'

export type NavTab = 'pond' | 'graph' | 'alerts' | 'settings'

const TABS: Array<{ id: NavTab; to: string; label: string; icon: IconName }> = [
  { id: 'pond', to: '/pond', label: 'บ่อ', icon: 'drop' },
  { id: 'graph', to: '/graph', label: 'กราฟ', icon: 'chart' },
  { id: 'alerts', to: '/alerts', label: 'แจ้งเตือน', icon: 'bell' },
  { id: 'settings', to: '/settings', label: 'ตั้งค่า', icon: 'gear' },
]

const SHOP_TAB: (typeof TABS)[number] = { id: 'pond', to: '/shop', label: 'ร้าน', icon: 'grid' }

/** The menu of every screen: the alerts tab counts the unacknowledged alarms of all ponds. */
export function BottomNav({ current }: { current: NavTab }) {
  const { role } = useSession()
  return <BottomNavView current={current} badge={useUnackedCount()} shop={role === 'owner' || role === 'technician'} />
}

/** Floating menu with a word under each icon (spec 8). */
export function BottomNavView({ current, badge, shop }: { current: NavTab; badge?: number; shop?: boolean }) {
  // shop staff reach the ponds through the shop, so their first tab goes there (never shown as the current one)
  const tabs = shop ? [SHOP_TAB, ...TABS.slice(1)] : TABS
  return (
    <nav className="tabs" aria-label="เมนูหลัก">
      {tabs.map((t) => {
        const on = t.id === current && t.to !== '/shop'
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
