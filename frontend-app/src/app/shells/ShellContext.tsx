import { createContext, useContext, type ReactNode } from 'react'
import type { Role } from '@/domain/permissions'
import type { RailPond } from '@/ui/SideNav'
import { ToastHost } from '@/ui/Toast'
import type { ShellProps } from './AppShell'
import type { NavTab } from './nav'

/** `navSections`, `navFooter` and `railPonds` are the computer menu's own parts (the customer's ponds, shop box and
 *  account): the route-level shell sets them once, and every frame under it passes them on to AppShell. */
export type ShellValue = {
  kind: 'customer' | 'shop'
  tabs: NavTab[]
  role?: Role
  navHeader?: ShellProps['navHeader']
  navSections?: ShellProps['navSections']
  navFooter?: ShellProps['navFooter']
  railPonds?: RailPond[]
  search?: ShellProps['search']
  onIntentData?: (path: string) => void
}

const ShellContext = createContext<ShellValue | null>(null)

/** The route-level shells (phase 1) and the tests provide this; the frames read it and render AppShell,
 *  so a screen never passes `kind` or `tabs` itself (ruling R2). It also holds the one ToastHost: it stays mounted
 *  while the pages under it change, so a toast shown just before `navigate('..')` is still seen, and a screen hook
 *  (above its frame) or a child in DetailHost's Drawer can call `useToast()`. */
export function ShellProvider({ children, ...value }: ShellValue & { children: ReactNode }) {
  return (
    <ShellContext.Provider value={value}>
      <ToastHost>{children}</ToastHost>
    </ShellContext.Provider>
  )
}

export function useShell(): ShellValue {
  const v = useContext(ShellContext)
  if (!v) throw new Error('useShell needs a <ShellProvider> above it')
  return v
}
