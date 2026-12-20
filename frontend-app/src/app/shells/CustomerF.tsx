import { useCallback, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Outlet, useLocation, useSearchParams } from 'react-router'
import { prefetchAlertsData, prefetchDataForPath, prefetchGraphData } from '@/app/dataPrefetch'
import { FRoot } from '@/app/FRoot'
import { shouldPreloadRoutes } from '@/app/routePreload'
import { useSession } from '@/app/session'
import { useUnackedCount } from '@/alerts/useAlerts'
import { useResolvedTheme } from '@/app/resolvedTheme'
import type { ThemeChoice } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'
import { lastPond, usePonds } from '@/pond/usePonds'
import { useTb } from '@/tb/context'
import { useCustomerChrome } from './customerChrome'
import { CUSTOMER_TABS, SHOP_TABS, STAFF_TABS } from './nav'
import { ShellProvider } from './ShellContext'

/** The customer's F branch (doc 5 section 5): the F root and the customer shell around every page that has moved,
 *  with the menu's ponds, shop box and account set once here for all of them.
 *  `theme`, when given, beats the user's saved theme (the test router uses it). */
export function CustomerF({ theme }: { theme?: ThemeChoice }) {
  const { display } = useDisplay()
  const { role } = useSession()
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  const qc = useQueryClient()
  const tb = useTb()
  const chrome = useCustomerChrome()
  const unacked = useUnackedCount()
  const staff = role === 'owner' || role === 'technician'
  const preview = staff && searchParams.get('preview') === '1'
  const { ponds, loading: pondsLoading } = usePonds()
  const savedPond = lastPond()
  const directPondId = !staff && savedPond && ponds.some((p) => p.id === savedPond) ? savedPond : null
  const activePondId = directPondId ?? ponds[0]?.id ?? ''
  const activeTempKey = ponds.find((p) => p.id === activePondId)?.view?.tempKey
  const pondIdsKey = ponds.map((p) => p.id).join(',')

  useEffect(() => {
    if (staff || pondsLoading || !pondIdsKey || pathname.startsWith('/start') || !shouldPreloadRoutes()) return
    const ids = pondIdsKey.split(',')
    const run = () => {
      prefetchAlertsData(qc, tb, ids)
      if (activePondId) prefetchGraphData(qc, tb, activePondId, { tempKey: activeTempKey })
    }
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(run, { timeout: 1500 })
      return () => w.cancelIdleCallback?.(id)
    }
    const id = window.setTimeout(run, 800)
    return () => window.clearTimeout(id)
  }, [staff, pondsLoading, pondIdsKey, pathname, activePondId, activeTempKey, qc, tb])

  const onIntentData = useCallback(
    (path: string) => {
      if (staff || !pondIdsKey) return
      prefetchDataForPath(path, {
        qc,
        tb,
        pondIds: pondIdsKey.split(','),
        activePondId: activePondId || undefined,
        tempKey: activeTempKey,
      })
    },
    [staff, pondIdsKey, activePondId, activeTempKey, qc, tb],
  )

  const tabs = preview
    ? SHOP_TABS
    : staff
      ? STAFF_TABS
      : CUSTOMER_TABS.map((t) => {
          if (t.to === '/alerts' && unacked > 0) return { ...t, badge: unacked }
          if (t.to === '/pond' && directPondId) return { ...t, to: `/pond/${directPondId}`, also: ['/pond'] }
          return t
        })
  return (
    <FRoot theme={useResolvedTheme(theme ?? display.theme)} motion={display.motion}>
      <ShellProvider
        kind={staff ? 'shop' : 'customer'}
        tabs={tabs}
        role={role ?? undefined}
        onIntentData={staff ? undefined : onIntentData}
        {...chrome}
      >
        <Outlet />
      </ShellProvider>
    </FRoot>
  )
}
