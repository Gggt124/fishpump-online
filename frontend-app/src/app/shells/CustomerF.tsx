import { Outlet } from 'react-router'
import { FRoot } from '@/app/FRoot'
import { useSession } from '@/app/session'
import { useResolvedTheme } from '@/app/theme'
import type { ThemeChoice } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'
import { CUSTOMER_TABS } from './nav'
import { ShellProvider } from './ShellContext'

/** The customer's F branch (doc 5 section 5): the F root and the customer shell around every page that has moved.
 *  `theme`, when given, beats the user's saved theme (the test router uses it). */
export function CustomerF({ theme }: { theme?: ThemeChoice }) {
  const { display } = useDisplay()
  const { role } = useSession()
  return (
    <FRoot theme={useResolvedTheme(theme ?? display.theme)} motion={display.motion}>
      <ShellProvider kind="customer" tabs={CUSTOMER_TABS} role={role ?? undefined}>
        <Outlet />
      </ShellProvider>
    </FRoot>
  )
}
