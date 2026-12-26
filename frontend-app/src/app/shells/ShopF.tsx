import { Suspense, useEffect } from 'react'
import { Navigate, Outlet } from 'react-router'
import { archived } from '@/app/features'
import { DelayedFallback } from '@/app/DelayedFallback'
import { FRoot } from '@/app/FRoot'
import { useResolvedTheme } from '@/app/resolvedTheme'
import { useSession } from '@/app/session'
import type { Role } from '@/domain/permissions'
import type { ThemeChoice } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'
import { Empty, Skeleton } from '@/ui/Feedback'
import { useToast } from '@/ui/Toast'
import { SHOP_TABS } from './nav'
import { ShellProvider } from './ShellContext'
import { useShopChrome } from './shopChrome'

const isStaff = (role: Role | null) => role === 'owner' || (!archived('shopStaff') && role === 'technician')

/** Layout guard for `/shop*`: non-staff redirect to `/pond`, and `ownerOnly` routes redirect technicians to `/shop`. */
export function RequireShop({ ownerOnly }: { ownerOnly?: boolean }) {
  const { status, role } = useSession()
  if (status === 'loading') {
    return (
      <div className="p-4 flex flex-col gap-3" role="status" aria-busy="true">
        <Skeleton w="100%" h={96} r={16} />
        <Skeleton w="100%" h={64} r={16} />
      </div>
    )
  }
  const staff = isStaff(role)
  if (!staff) return <Navigate to="/pond" replace />
  if (ownerOnly && role !== 'owner') return <Navigate to="/shop" replace />
  return <Outlet />
}

/** Lazy F shell for `/shop*` routes: sets `<FRoot>`, `<RequireShop>`, and `<ShellProvider kind="shop" tabs={SHOP_TABS}>`. */
export function ShopF({ theme }: { theme?: ThemeChoice }) {
  const { display } = useDisplay()
  const { status, role, retry } = useSession()
  const resolvedTheme = useResolvedTheme(theme ?? display.theme)
  const staff = isStaff(role)

  if (status === 'signedIn' && !staff) return <Navigate to="/pond" replace />
  if (status === 'error') {
    return (
      <FRoot theme={resolvedTheme} motion={display.motion}>
        <div className="p-4">
          <Empty icon="cloudx" tone="bad" title="ติดต่อเซิร์ฟเวอร์ไม่ได้" action={{ label: 'ลองใหม่', onClick: retry }} />
        </div>
      </FRoot>
    )
  }
  if (status === 'loading') {
    return (
      <FRoot theme={resolvedTheme} motion={display.motion}>
        <div className="p-4 flex flex-col gap-3" role="status" aria-busy="true">
          <Skeleton w="100%" h={96} r={16} />
          <Skeleton w="100%" h={64} r={16} />
        </div>
      </FRoot>
    )
  }
  return <ShopFReady theme={resolvedTheme} motion={display.motion} />
}

function ImpersonationNoticeToast() {
  const { impersonationNotice, clearImpersonationNotice, pendingShopReturn, clearPendingShopReturn } = useSession()
  const toast = useToast()
  useEffect(() => {
    if (pendingShopReturn) clearPendingShopReturn()
  }, [pendingShopReturn, clearPendingShopReturn])
  useEffect(() => {
    if (!impersonationNotice) return
    toast.show(impersonationNotice, { level: 'info' })
    clearImpersonationNotice()
  }, [impersonationNotice, clearImpersonationNotice, toast])
  return null
}

function ShopFReady({ theme, motion }: { theme: 'light' | 'dark'; motion: boolean }) {
  const { role } = useSession()
  const { unackedShop, ...chrome } = useShopChrome()
  const tabs = SHOP_TABS.map((t) => (t.to === '/shop/alerts' && unackedShop > 0 ? { ...t, badge: unackedShop } : t))
  return (
    <FRoot theme={theme} motion={motion}>
      <ShellProvider kind="shop" tabs={tabs} role={role ?? undefined} {...chrome}>
        <ImpersonationNoticeToast />
        <Suspense
          fallback={
            <DelayedFallback delayMs={180}>
              <div className="p-4 flex flex-col gap-3" role="status" aria-busy="true">
                <Skeleton w="100%" h={96} r={16} />
                <Skeleton w="100%" h={64} r={16} />
              </div>
            </DelayedFallback>
          }
        >
          <Outlet />
        </Suspense>
      </ShellProvider>
    </FRoot>
  )
}
