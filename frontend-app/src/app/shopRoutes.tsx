import { Navigate } from 'react-router'
import { archived } from '@/app/features'
import { TelegramLinkScreen } from '@/screens/alerts/TelegramLinkScreen'
import { DisplayScreen } from '@/screens/settings/DisplayScreen'
import { PasswordScreen } from '@/screens/settings/PasswordPanel'
import { SafeRangeScreen } from '@/screens/settings/SafeRangeScreen'
import { AddPondScreen } from '@/screens/shop/AddPondScreen'
import { CoolingPanel } from '@/screens/shop/CoolingPanel'
import { CustomersScreen } from '@/screens/shop/CustomersScreen'
import { FirmwareScreen } from '@/screens/shop/FirmwareScreen'
import { ProtectionPanel } from '@/screens/shop/ProtectionPanel'
import { RolesScreen } from '@/screens/shop/RolesScreen'
import { ShopAlertsScreen } from '@/screens/shop/ShopAlertsScreen'
import { ShopInfoEditPanel } from '@/screens/shop/ShopInfoEditPanel'
import { ShopPondScreen } from '@/screens/shop/ShopPondScreen'
import { ShopPondsScreen } from '@/screens/shop/ShopPondsScreen'
import { ShopRuleEditPanel, ShopRulesPanel } from '@/screens/shop/ShopRulesPanel'
import { ShopNotifySettingsScreen, ShopSettingsIndex, ShopSettingsScreen } from '@/screens/shop/ShopSettingsScreen'
import { TechnicianAccounts } from '@/screens/shop/TechnicianAccounts'

export { RequireShop, ShopF } from './shells/ShopF'

export function ShopOverviewRoute({ all }: { all?: boolean }) {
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

export {
  ShopPumpTimerRoute,
  ShopSafeRangeRoute,
  ShopWashTimerRoute,
  ShopWifiRoute,
} from '@/screens/shop/ShopPondCustomerSettings'

export function ShopCustomersRoute() {
  return <CustomersScreen />
}

export function ShopAddRoute() {
  return <AddPondScreen />
}

export function ShopAddSafeRoute() {
  return <SafeRangeScreen shopAdd />
}

export function ShopFirmwareRoute() {
  return <FirmwareScreen />
}

export function ShopSettingsRoute() {
  return <ShopSettingsScreen />
}

export function ShopSettingsIndexRoute() {
  return <ShopSettingsIndex />
}

export function ShopTechsRoute() {
  if (archived('shopStaff')) return <Navigate to="/shop/settings" replace />
  return <TechnicianAccounts />
}

export function ShopInfoRoute() {
  return <ShopInfoEditPanel />
}

export function ShopRolesRoute() {
  if (archived('shopStaff')) return <Navigate to="/shop/settings" replace />
  return <RolesScreen />
}

export function ShopNotifyRoute() {
  return <ShopNotifySettingsScreen />
}

const SHOP_TG_DESC = 'เรื่องของทุกบ่อในร้านจะส่งเข้า Telegram ของคุณทันที แม้ไม่ได้เปิดแอป'

export function ShopNotifyTelegramRoute() {
  return <TelegramLinkScreen backTo="/shop/settings/notify" description={SHOP_TG_DESC} />
}

export function ShopAlertsTelegramRoute() {
  return <TelegramLinkScreen backTo="/shop/alerts?tab=channels" description={SHOP_TG_DESC} />
}

export function ShopDisplayRoute() {
  return <DisplayScreen backTo="/shop/settings" />
}

export function ShopPasswordRoute() {
  return <PasswordScreen backTo="/shop/settings" />
}

export function ShopAlertsRoute() {
  return <ShopAlertsScreen />
}
