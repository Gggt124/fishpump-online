import { archived } from '@/app/features'
import type { Role } from '@/domain/permissions'

export const loadAlertsScreen = () => import('@/screens/alerts/AlertsScreen').then((m) => m.AlertsScreen)
export const loadAlertDetailScreen = () => import('@/screens/alerts/AlertDetailScreen').then((m) => m.AlertDetailScreen)
export const loadRuleEditScreen = () => import('@/screens/alerts/RuleEditScreen').then((m) => m.RuleEditScreen)
export const loadTelegramLinkScreen = () => import('@/screens/alerts/TelegramLinkScreen').then((m) => m.TelegramLinkScreen)
export const loadGraphScreen = () => import('@/screens/graph/GraphScreen').then((m) => m.GraphScreen)
export const loadGraphFullScreen = () => import('@/screens/graph/GraphFullScreen')
export const loadSettingsShell = () => import('@/screens/settings/SettingsShell').then((m) => m.SettingsShell)
export const loadSettingsScreen = () => import('@/screens/settings/SettingsScreen').then((m) => m.SettingsScreen)
export const loadSafeRangeScreen = () => import('@/screens/settings/SafeRangeScreen').then((m) => m.SafeRangeScreen)
export const loadPumpTimerScreen = () => import('@/screens/settings/PumpTimerScreen').then((m) => m.PumpTimerScreen)
export const loadWashTimerScreen = () => import('@/screens/settings/WashTimerScreen').then((m) => m.WashTimerScreen)
export const loadGuardScreen = () => import('@/screens/settings/GuardScreen').then((m) => m.GuardScreen)
export const loadWifiScreen = () => import('@/screens/settings/WifiScreen').then((m) => m.WifiScreen)
export const loadPeopleScreen = () => import('@/screens/settings/PeopleScreen').then((m) => m.PeopleScreen)
export const loadNotifySettingsScreen = () => import('@/screens/settings/NotifySettingsScreen').then((m) => m.NotifySettingsScreen)
export const loadShopInfoScreen = () => import('@/screens/settings/ShopInfoScreen').then((m) => m.ShopInfoScreen)
export const loadPhoneScreen = () => import('@/screens/settings/PhoneScreen').then((m) => m.PhoneScreen)
export const loadDisplayScreen = () => import('@/screens/settings/DisplayScreen').then((m) => m.DisplayScreen)
export const loadPasswordScreen = () => import('@/screens/settings/PasswordPanel').then((m) => m.PasswordScreen)
export const loadUnitPriceScreen = () => import('@/screens/settings/UnitPricePanel').then((m) => m.UnitPriceScreen)
export const loadShopRoutes = () => import('./shopRoutes')

type Loader = () => Promise<unknown>

const PATH_LOADERS: Array<[RegExp, Loader[]]> = [
  [/^\/shop(\/|$)/, [loadShopRoutes]],
  [/^\/graph\/full(\/|$)/, [loadGraphFullScreen]],
  [/^\/graph(\/|$)/, [loadGraphScreen]],
  [/^\/alerts\/telegram(\/|$)/, [loadAlertsScreen, loadTelegramLinkScreen]],
  [/^\/alerts\/rules(\/|$)/, [loadAlertsScreen, loadRuleEditScreen]],
  [/^\/alerts\/[^/]+/, [loadAlertsScreen, loadAlertDetailScreen]],
  [/^\/alerts(\/|$)/, [loadAlertsScreen]],
  [/^\/settings\/[^/]+\/safe(\/|$)/, [loadSettingsShell, loadSafeRangeScreen]],
  [/^\/settings\/[^/]+\/pump(\/|$)/, [loadSettingsShell, loadPumpTimerScreen]],
  [/^\/settings\/[^/]+\/wash(\/|$)/, [loadSettingsShell, loadWashTimerScreen]],
  [/^\/settings\/[^/]+\/guard(\/|$)/, [loadSettingsShell, loadGuardScreen]],
  [/^\/settings\/[^/]+\/wifi(\/|$)/, [loadSettingsShell, loadWifiScreen]],
  [/^\/settings\/[^/]+\/people(\/|$)/, [loadSettingsShell, loadPeopleScreen]],
  [/^\/settings\/notify\/telegram(\/|$)/, [loadSettingsShell, loadTelegramLinkScreen]],
  [/^\/settings\/notify(\/|$)/, [loadSettingsShell, loadNotifySettingsScreen]],
  [/^\/settings\/contact(\/|$)/, [loadSettingsShell, loadShopInfoScreen]],
  [/^\/settings\/phone(\/|$)/, [loadSettingsShell, loadPhoneScreen]],
  [/^\/settings\/display(\/|$)/, [loadSettingsShell, loadDisplayScreen]],
  [/^\/settings\/password(\/|$)/, [loadSettingsShell, loadPasswordScreen]],
  [/^\/settings\/unit-price(\/|$)/, archived('powerCost') ? [loadSettingsShell] : [loadSettingsShell, loadUnitPriceScreen]],
  [/^\/settings(\/|$)/, [loadSettingsShell, loadSettingsScreen]],
]

export function shouldPreloadRoutes(): boolean {
  if (typeof navigator === 'undefined') return false
  return (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData !== true
}

function fireLoaders(loaders: Loader[]): void {
  for (const load of loaders) {
    void load().catch(() => {})
  }
}

export function preloadMainRoutes(role: Role | null): void {
  if (!role || !shouldPreloadRoutes()) return
  const loaders: Loader[] =
    role === 'owner' || (!archived('shopStaff') && role === 'technician')
      ? [loadShopRoutes]
      : [loadGraphScreen, loadAlertsScreen, loadSettingsShell, loadSettingsScreen]
  fireLoaders(loaders)
}

export function preloadRouteForPath(pathname: string): void {
  if (!shouldPreloadRoutes()) return
  const clean = pathname.split('?')[0].split('#')[0]
  for (const [pattern, loaders] of PATH_LOADERS) {
    if (pattern.test(clean)) {
      fireLoaders(loaders)
      return
    }
  }
}
