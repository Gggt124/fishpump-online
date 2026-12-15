import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useResolvedTheme } from '@/app/resolvedTheme'
import { AddPondScreen } from '@/screens/shop/AddPondScreen'
import { CoolingPanel } from '@/screens/shop/CoolingPanel'
import { CustomersScreen } from '@/screens/shop/CustomersScreen'
import { FirmwareScreen } from '@/screens/shop/FirmwareScreen'
import { ProtectionPanel } from '@/screens/shop/ProtectionPanel'
import { ShopAlertsScreen } from '@/screens/shop/ShopAlertsScreen'
import { ShopPondScreen } from '@/screens/shop/ShopPondScreen'
import { ShopPondsScreen } from '@/screens/shop/ShopPondsScreen'
import { ShopRuleEditPanel, ShopRulesPanel } from '@/screens/shop/ShopRulesPanel'
import { ShopSettingsScreen } from '@/screens/shop/ShopSettingsScreen'
import type { ThemeChoice } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'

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

export function LegacyOverviewRoute({ all }: { theme?: ThemeChoice; all?: boolean }) {
  if (all) return <Navigate to="/shop" replace />
  return <ShopPondsScreen />
}

export function ShopPondRoute() {
  return <ShopPondScreen />
}

export function ShopGuardRoute() {
  return <ProtectionPanel />
}

export function ShopCoolingRoute() {
  return <CoolingPanel />
}

export function ShopRulesRoute() {
  return <ShopRulesPanel />
}

export function ShopRuleEditRoute() {
  return <ShopRuleEditPanel />
}

export function LegacyCustomersRoute(_props: { theme?: ThemeChoice }) {
  return <CustomersScreen />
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

export function ShopAlertsRoute() {
  return <ShopAlertsScreen />
}
