import { Link } from 'react-router'
import { useUnackedCount } from '@/alerts/useAlerts'
import { Icon, type IconName } from './Icon'

export type NavTab = 'pond' | 'graph' | 'alerts' | 'settings'

const TABS: Array<{ id: NavTab; to: string; label: string; icon: IconName }> = [
  { id: 'pond', to: '/pond', label: 'บ่อ', icon: 'drop' },
  { id: 'graph', to: '/graph', label: 'กราฟ', icon: 'chart' },
  { id: 'alerts', to: '/alerts', label: 'แจ้งเตือน', icon: 'bell' },
  { id: 'settings', to: '/settings', label: 'ตั้งค่า', icon: 'gear' },
]

/** The menu of every screen: the alerts tab counts the unacknowledged alarms of all ponds. */
export function BottomNav({ current }: { current: NavTab }) {
  return <BottomNavView current={current} badge={useUnackedCount()} />
}

/** Floating menu with a word under each icon (spec 8). */
export function BottomNavView({ current, badge }: { current: NavTab; badge?: number }) {
  return (
    <nav className="tabs" aria-label="เมนูหลัก">
      {TABS.map((t) => {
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
