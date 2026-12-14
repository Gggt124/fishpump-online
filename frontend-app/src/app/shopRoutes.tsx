import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { PageFrame } from '@/app/frames'
import { useResolvedTheme } from '@/app/resolvedTheme'
import { useShopBellPopover } from '@/app/shells/shopChrome'
import { AddPondScreen } from '@/screens/shop/AddPondScreen'
import { CustomersScreen } from '@/screens/shop/CustomersScreen'
import { FirmwareScreen } from '@/screens/shop/FirmwareScreen'
import { OverviewScreen } from '@/screens/shop/OverviewScreen'
import { ShopPondScreen } from '@/screens/shop/ShopPondScreen'
import { ShopSettingsScreen } from '@/screens/shop/ShopSettingsScreen'
import type { ThemeChoice } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'
import { Empty } from '@/ui/Feedback'

export { RequireShop, ShopF } from './shells/ShopF'

/** Temporary `.ph` wrapper for legacy shop screens until Tasks 3–7 migrate each screen to F. */
export function LegacyShopWrap({ theme, children }: { theme?: ThemeChoice; children: ReactNode }) {
  const { display } = useDisplay()
  const resolved = useResolvedTheme(theme ?? display.theme)
  return (
    <div className="ph" data-theme={resolved} data-motion={display.motion ? undefined : 'off'}>
      <div className="wrap">{children}</div>
    </div>
  )
}

export function LegacyOverviewRoute({ theme, all }: { theme?: ThemeChoice; all?: boolean }) {
  return <LegacyShopWrap theme={theme}><OverviewScreen all={all} /></LegacyShopWrap>
}

export function LegacyShopPondRoute({ theme }: { theme?: ThemeChoice }) {
  return <LegacyShopWrap theme={theme}><ShopPondScreen /></LegacyShopWrap>
}

export function LegacyCustomersRoute({ theme }: { theme?: ThemeChoice }) {
  return <LegacyShopWrap theme={theme}><CustomersScreen /></LegacyShopWrap>
}

export function LegacyAddPondRoute({ theme }: { theme?: ThemeChoice }) {
  return <LegacyShopWrap theme={theme}><AddPondScreen /></LegacyShopWrap>
}

export function LegacyFirmwareRoute({ theme }: { theme?: ThemeChoice }) {
  return <LegacyShopWrap theme={theme}><FirmwareScreen /></LegacyShopWrap>
}

export function LegacyShopSettingsRoute({ theme }: { theme?: ThemeChoice }) {
  return <LegacyShopWrap theme={theme}><ShopSettingsScreen /></LegacyShopWrap>
}

/** Temporary F-shell screen for `/shop/alerts*` until Task 5 implements `ShopAlertsScreen`. */
export function ShopAlertsStub() {
  const { bell, popover } = useShopBellPopover()
  const navigate = useNavigate()
  return (
    <PageFrame title="แจ้งเตือน" bell={bell}>
      <Empty icon="bell" tone="blue" title="แจ้งเตือนของร้าน" detail="ดูเรื่องแจ้งที่ยังไม่มีใครรับทราบจากกระดิ่งด้านบน" action={{ label: 'กลับหน้ารวมบ่อ', onClick: () => navigate('/shop') }} />
      {popover}
    </PageFrame>
  )
}
