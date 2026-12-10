import { createContext, useContext, type ReactNode } from 'react'
import type { Role } from '@/domain/permissions'
import { ToastHost } from '@/ui/Toast'
import type { NavTab } from './nav'

export type ShellValue = { kind: 'customer' | 'shop'; tabs: NavTab[]; role?: Role }

const ShellContext = createContext<ShellValue | null>(null)

/** The route-level shells (phase 1) and the tests provide this; the frames read it and render AppShell,
 *  so a screen never passes `kind` or `tabs` itself (ruling R2). It also holds the one ToastHost: it stays mounted
 *  while the pages under it change, so a toast shown just before `navigate('..')` is still seen, and a screen hook
 *  (above its frame) or a child in DetailHost's Drawer can call `useToast()`. */
export function ShellProvider({ kind, tabs, role, children }: ShellValue & { children: ReactNode }) {
  return (
    <ShellContext.Provider value={{ kind, tabs, role }}>
      <ToastHost>{children}</ToastHost>
    </ShellContext.Provider>
  )
}

export function useShell(): ShellValue {
  const v = useContext(ShellContext)
  if (!v) throw new Error('useShell needs a <ShellProvider> above it')
  return v
}
