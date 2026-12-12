import { Outlet } from 'react-router'
import { FRoot } from '@/app/FRoot'
import { useSession } from '@/app/session'
import { useUnackedCount } from '@/alerts/useAlerts'
import { useResolvedTheme } from '@/app/theme'
import type { ThemeChoice } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'
import { useCustomerChrome } from './customerChrome'
import { CUSTOMER_TABS, STAFF_TABS } from './nav'
import { ShellProvider } from './ShellContext'

/** The customer's F branch (doc 5 section 5): the F root and the customer shell around every page that has moved,
 *  with the menu's ponds, shop box and account set once here for all of them.
 *  `theme`, when given, beats the user's saved theme (the test router uses it). */
export function CustomerF({ theme }: { theme?: ThemeChoice }) {
  const { display } = useDisplay()
  const { role } = useSession()
  const chrome = useCustomerChrome()
  const unacked = useUnackedCount()
  const staff = role === 'owner' || role === 'technician'
  return (
    <FRoot theme={useResolvedTheme(theme ?? display.theme)} motion={display.motion}>
      <ShellProvider kind={staff ? 'shop' : 'customer'} tabs={staff ? STAFF_TABS : CUSTOMER_TABS.map((t) => (t.to === '/alerts' && unacked > 0 ? { ...t, badge: unacked } : t))} role={role ?? undefined} {...chrome}>
        <Outlet />
      </ShellProvider>
    </FRoot>
  )
}
