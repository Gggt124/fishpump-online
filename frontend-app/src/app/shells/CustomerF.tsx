import { lazy, Suspense, useCallback, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Navigate, Outlet, useLocation, useMatch, useSearchParams } from 'react-router'
import { prefetchAlertsData, prefetchDataForPath, prefetchGraphData } from '@/app/dataPrefetch'
import { DelayedFallback } from '@/app/DelayedFallback'
import { archived } from '@/app/features'
import { FRoot } from '@/app/FRoot'
import { ImpersonationBar } from '@/app/ImpersonationBar'
import { loadShopRoutes, shouldPreloadRoutes } from '@/app/routePreload'
import { useSession } from '@/app/session'
import { useUnackedCount } from '@/alerts/useAlerts'
import { useResolvedTheme } from '@/app/resolvedTheme'
import type { ThemeChoice } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'
import { lastPond, usePonds } from '@/pond/usePonds'
import { useTb } from '@/tb/context'
import { useCustomerChrome } from './customerChrome'
import { CUSTOMER_TABS } from './nav'
import { ShellProvider } from './ShellContext'

const LazyShopF = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopF })))

/** Guards customer routes from shop staff: only `/pond/:pondId?preview=1` is allowed for staff,
 *  rendered inside `ShopF` (SHOP_TABS + shop chrome). All other customer routes redirect to `/shop`. */
export function CustomerF({ theme }: { theme?: ThemeChoice }) {
  const { role, pendingShopReturn } = useSession()
  const [searchParams] = useSearchParams()
  const pondMatch = useMatch('/pond/:pondId/*')
  const staff = role === 'owner' || (!archived('shopStaff') && role === 'technician')
  if (staff) {
    if (pendingShopReturn) return <Navigate to={pendingShopReturn} replace />
    if (pondMatch?.params.pondId) {
      if (searchParams.get('preview') === '1') {
        return (
          <Suspense fallback={<DelayedFallback delayMs={180}><div className="f p-4" role="status" aria-busy="true">กำลังโหลด…</div></DelayedFallback>}>
            <LazyShopF theme={theme} />
          </Suspense>
        )
      }
      return <Navigate to={`/shop/pond/${pondMatch.params.pondId}`} replace />
    }
    return <Navigate to="/shop" replace />
  }
  return <CustomerFReady theme={theme} />
}

function CustomerFReady({ theme }: { theme?: ThemeChoice }) {
  const { display } = useDisplay()
  const { role, impersonation } = useSession()
  const { pathname } = useLocation()
  const qc = useQueryClient()
  const tb = useTb()
  const chrome = useCustomerChrome()
  const unacked = useUnackedCount()
  const { ponds, loading: pondsLoading } = usePonds()
  const savedPond = lastPond()
  const directPondId = savedPond && ponds.some((p) => p.id === savedPond) ? savedPond : null
  const activePondId = directPondId ?? ponds[0]?.id ?? ''
  const activeTempKey = ponds.find((p) => p.id === activePondId)?.view?.tempKey
  const pondIdsKey = ponds.map((p) => p.id).join(',')

  useEffect(() => {
    if (pondsLoading || !pondIdsKey || pathname.startsWith('/start') || !shouldPreloadRoutes()) return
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
  }, [pondsLoading, pondIdsKey, pathname, activePondId, activeTempKey, qc, tb])

  const onIntentData = useCallback(
    (path: string) => {
      if (!pondIdsKey) return
      prefetchDataForPath(path, {
        qc,
        tb,
        pondIds: pondIdsKey.split(','),
        activePondId: activePondId || undefined,
        tempKey: activeTempKey,
      })
    },
    [pondIdsKey, activePondId, activeTempKey, qc, tb],
  )

  const tabs = CUSTOMER_TABS.map((t) => {
    if (t.to === '/alerts' && unacked > 0) return { ...t, badge: unacked }
    if (t.to === '/pond' && directPondId) return { ...t, to: `/pond/${directPondId}`, also: ['/pond'] }
    return t
  })
  const shell = (
    <ShellProvider
      kind="customer"
      tabs={tabs}
      role={role ?? undefined}
      onIntentData={onIntentData}
      {...chrome}
    >
      <Outlet />
    </ShellProvider>
  )
  return (
    <FRoot theme={useResolvedTheme(theme ?? display.theme)} motion={display.motion}>
      {impersonation ? (
        <div className="imp-wrap">
          <ImpersonationBar />
          {shell}
        </div>
      ) : (
        shell
      )}
    </FRoot>
  )
}
