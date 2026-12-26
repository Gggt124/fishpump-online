import type { IconName } from '@/ui/Icon'

export type NavTab = { to: string; label: string; /** the computer menu's word for it, when the board words it differently from the phone bar */ deskLabel?: string; icon: IconName; badge?: number; ownerOnly?: boolean; /** other paths where this tab is the current one */ also?: string[] }

/** Doc 3 4.3, customer app: the same four on the phone bar and on the computer side menu. */
export const CUSTOMER_TABS: NavTab[] = [
  { to: '/pond', label: 'บ่อ', deskLabel: 'ภาพรวม', icon: 'pond' },
  { to: '/graph', label: 'กราฟ', icon: 'chart' },
  { to: '/alerts', label: 'แจ้งเตือน', icon: 'bell' },
  { to: '/settings', label: 'ตั้งค่า', icon: 'gear' },
]

/** Doc 3 4.3, shop app: four tabs (the old fifth, the overview, is folded into บ่อ).
 *  None is `ownerOnly`: a technician opens ตั้งค่า too, and the owner-only pages inside it carry the lock (doc 3 3.1, 7.6). */
export const SHOP_TABS: NavTab[] = [
  { to: '/shop', label: 'บ่อ', icon: 'pond', also: ['/pond'] },
  { to: '/shop/customers', label: 'ลูกค้า', icon: 'users' },
  { to: '/shop/alerts', label: 'แจ้งเตือน', icon: 'bell' },
  { to: '/shop/settings', label: 'ตั้งค่า', icon: 'gear', also: ['/shop/firmware'] },
]
