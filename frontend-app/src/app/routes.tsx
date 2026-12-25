import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react'
import { createBrowserRouter, createMemoryRouter, createRoutesFromElements, Navigate, Outlet, Route, useLocation, type RouteObject } from 'react-router'
import { PondIndex } from '@/screens/pond/PondIndex'
import { PondRoute, WaterRoute } from '@/screens/pond/PondRoute'
import { CoolingScreen } from '@/screens/pond/CoolingScreen'
import { WashScreen } from '@/screens/pond/WashScreen'
import { PowerScreen } from '@/screens/pond/PowerScreen'
import { PumpScreen } from '@/screens/pond/PumpScreen'
import { WorkingScreen } from '@/screens/pond/WorkingScreen'
import { needsOnboarding } from '@/domain/onboarding'
import { roleOf, type Role } from '@/domain/permissions'
import { TEXT_SCALE, type ThemeChoice } from '@/settings/display'
import { DisplayProvider, useDisplay } from '@/settings/useDisplay'
import { SessionProvider, useSession } from '@/app/session'
import { isPathAllowedForRole, safeFrom } from '@/app/safeFrom'
import { CustomerF } from '@/app/shells/CustomerF'
import { PersistentShellLayout } from '@/app/shells/ShellChromeContext'
import { BlockedScreen, LoadError, Splash } from '@/app/AppStatus'
import { archived } from '@/app/features'
import { DelayedFallback } from './DelayedFallback'
import {
  loadAlertDetailScreen,
  loadAlertsScreen,
  loadDisplayScreen,
  loadGraphFullScreen,
  loadGraphScreen,
  loadGuardScreen,
  loadNotifySettingsScreen,
  loadPasswordScreen,
  loadPeopleScreen,
  loadPhoneScreen,
  loadPumpTimerScreen,
  loadRuleEditScreen,
  loadSafeRangeScreen,
  loadSettingsScreen,
  loadSettingsShell,
  loadShopInfoScreen,
  loadShopRoutes,
  loadTelegramLinkScreen,
  loadUnitPriceScreen,
  loadWashTimerScreen,
  loadWifiScreen,
  preloadMainRoutes,
  preloadRouteForPath,
  shouldPreloadRoutes,
} from './routePreload'

export { DelayedFallback, preloadMainRoutes, preloadRouteForPath, shouldPreloadRoutes }

const paneLoading = <div className="empty" role="status" aria-busy="true"><p>กำลังโหลด…</p></div>
const delayedPaneLoading = <DelayedFallback delayMs={180}>{paneLoading}</DelayedFallback>

function lazyRoute<P extends object>(load: () => Promise<ComponentType<P>>, fallback: ReactNode = delayedPaneLoading) {
  const Comp = lazy(() => load().then((c) => ({ default: c })))
  return function LazyRoute(props: P) {
    return (
      <Suspense fallback={fallback}>
        <Comp {...props} />
      </Suspense>
    )
  }
}

const LoginScreen = lazyRoute(() => import('@/screens/login/LoginScreen').then((m) => m.LoginScreen), <Splash />)
const SetPasswordScreen = lazyRoute(() => import('@/screens/login/SetPasswordScreen').then((m) => m.SetPasswordScreen), <Splash />)
const AlertDetailScreen = lazyRoute(loadAlertDetailScreen)
const AlertsScreen = lazyRoute(loadAlertsScreen)
const RuleEditScreen = lazyRoute(loadRuleEditScreen)
const TelegramLinkScreen = lazyRoute(loadTelegramLinkScreen)
const GraphScreen = lazyRoute(loadGraphScreen)
const StartScreen = lazyRoute(() => import('@/screens/start/StartScreen').then((m) => m.StartScreen))
const SettingsShell = lazyRoute(loadSettingsShell)
const SettingsScreen = lazyRoute(loadSettingsScreen)
const SafeRangeScreen = lazyRoute(loadSafeRangeScreen)
const PumpTimerScreen = lazyRoute(loadPumpTimerScreen)
const WashTimerScreen = lazyRoute(loadWashTimerScreen)
const GuardScreen = lazyRoute(loadGuardScreen)
const NotifySettingsScreen = lazyRoute(loadNotifySettingsScreen)
const WifiScreen = lazyRoute(loadWifiScreen)
const PeopleScreen = lazyRoute(loadPeopleScreen)
const ShopInfoScreen = lazyRoute(loadShopInfoScreen)
const PhoneScreen = lazyRoute(loadPhoneScreen)
const DisplayScreen = lazyRoute(loadDisplayScreen)
const PasswordScreen = lazyRoute(loadPasswordScreen)
const UnitPriceScreen = lazyRoute(loadUnitPriceScreen)

function UnitPriceRoute() {
  if (archived('powerCost')) return <Navigate to="/settings" replace />
  return <UnitPriceScreen />
}

function PeopleRoute() {
  if (archived('pondPeople')) return <Navigate to="/settings" replace />
  return <PeopleScreen />
}

const GraphFullScreen = lazy(loadGraphFullScreen)
const LazyShopF = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopF })))
const LazyRequireShop = lazy(() => loadShopRoutes().then((m) => ({ default: m.RequireShop })))
const LazyShopOverview = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopOverviewRoute })))
const LazyShopPond = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopPondRoute })))
const LazyShopGuard = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopGuardRoute })))
const LazyShopCooling = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopCoolingRoute })))
const LazyShopRules = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopRulesRoute })))
const LazyShopRuleEdit = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopRuleEditRoute })))
const LazyShopSafeRange = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopSafeRangeRoute })))
const LazyShopPumpTimer = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopPumpTimerRoute })))
const LazyShopWashTimer = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopWashTimerRoute })))
const LazyShopWifi = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopWifiRoute })))
const LazyShopCustomers = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopCustomersRoute })))
const LazyShopAdd = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopAddRoute })))
const LazyShopAddSafe = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopAddSafeRoute })))
const LazyShopFirmware = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopFirmwareRoute })))
const LazyShopSettings = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopSettingsRoute })))
const LazyShopSettingsIndex = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopSettingsIndexRoute })))
const LazyShopTechs = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopTechsRoute })))
const LazyShopInfo = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopInfoRoute })))
const LazyShopRoles = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopRolesRoute })))
const LazyShopNotify = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopNotifyRoute })))
const LazyShopNotifyTelegram = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopNotifyTelegramRoute })))
const LazyShopDisplay = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopDisplayRoute })))
const LazyShopPassword = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopPasswordRoute })))
const LazyShopAlerts = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopAlertsRoute })))
const LazyShopAlertsTelegram = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopAlertsTelegramRoute })))

export type AppRouter = ReturnType<typeof createBrowserRouter>

/** The root route: the session lives inside the router, so session code may use router hooks. */
export function RootLayout() {
  return (
    <SessionProvider>
      <Outlet />
    </SessionProvider>
  )
}

function RequireSession({ theme }: { theme?: ThemeChoice }) {
  const { status, retry, blocked, signOut, signedOutByUser, impersonation, user } = useSession()
  const location = useLocation()
  if (status === 'loading') return <Splash theme={theme} />
  if (status === 'error') return <LoadError title="ติดต่อเซิร์ฟเวอร์ไม่ได้" onRetry={retry} theme={theme} />
  if (status === 'signedOut') {
    const from = signedOutByUser ? null : safeFrom(`${location.pathname}${location.search}${location.hash}`)
    return <Navigate to="/login" replace state={from ? { from } : undefined} />
  }
  if (blocked) return <BlockedScreen onSignOut={signOut} theme={theme} />
  return (
    <DisplayProvider key={impersonation ? `imp:${impersonation.userId}` : `own:${user?.id ?? ''}`}>
      <SignedInShell />
    </DisplayProvider>
  )
}

/** Above routes: the root font size is the user's text size, inside the signed-in app (login keeps its own). */
function SignedInShell() {
  const { display } = useDisplay()
  const { role } = useSession()
  useEffect(() => {
    document.documentElement.style.fontSize = TEXT_SCALE[display.textSize]
    return () => {
      document.documentElement.style.fontSize = ''
    }
  }, [display.textSize])
  useEffect(() => {
    if (!role || !shouldPreloadRoutes()) return
    const run = () => preloadMainRoutes(role)
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(run, { timeout: 600 })
      return () => w.cancelIdleCallback?.(id)
    }
    const id = window.setTimeout(run, 250)
    return () => window.clearTimeout(id)
  }, [role])
  return <Outlet />
}

/** Where a signed-in account starts: the shop for the owner, the pond for a customer. */
function homeOf(role: Role | null) {
  return role === 'owner' ? '/shop' : '/pond'
}

function LoginRoute() {
  const s = useSession()
  const location = useLocation()
  const from = safeFrom((location.state as { from?: unknown } | null)?.from)
  if (s.status === 'loading') return <Splash />
  if (s.status === 'error') return <LoadError title="ติดต่อเซิร์ฟเวอร์ไม่ได้" onRetry={s.retry} />
  if (s.status === 'signedIn' && !s.fresh) {
    return <Navigate to={from && isPathAllowedForRole(from, s.role) ? from : '/'} replace />
  }
  return (
    <LoginScreen
      notice={s.loginNotice}
      onSignedIn={(u) => {
        s.clearLoginNotice()
        s.setUser(u)
      }}
      redirectTo={from ?? '/'}
      resolveRedirect={(u) => (from && isPathAllowedForRole(from, roleOf(u)) ? from : '/')}
    />
  )
}

function ActivateRoute({ mode }: { mode: 'activate' | 'reset' }) {
  const { setUser } = useSession()
  return <SetPasswordScreen mode={mode} onSignedIn={setUser} />
}

function HomeRedirect() {
  const { role, impersonation } = useSession()
  const { display, ready, failed, onboardedAt } = useDisplay()
  if (role === 'customer' && !impersonation) {
    if (!ready && !failed) return <Splash theme={display.theme} />
    const settings = onboardedAt !== null ? { fishpump: { onboarded_at: onboardedAt } } : {}
    if (ready && needsOnboarding(role, settings)) {
      return <Navigate to="/start" replace />
    }
  }
  return <Navigate to={homeOf(role)} replace />
}

/** `theme`, when given, beats the user's saved theme (tests use it to force one). */
export function appRouteObjects(theme?: ThemeChoice): RouteObject[] {
  return [...appRoutes(theme), ...devRoutes]
}

/** The part gallery (doc 2 section 12): development only, outside the session, so it needs no ThingsBoard.
 *  Vite turns import.meta.env.DEV into false in a build, so this branch and its lazy chunk are left out. */
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [{ path: '/_ui', HydrateFallback: () => null, lazy: () => import('./devUi').then((m) => ({ Component: m.DevUi })) }]
  : []

function appRoutes(theme?: ThemeChoice): RouteObject[] {
  return createRoutesFromElements(
    <Route element={<RootLayout />}>
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/login/createPassword" element={<ActivateRoute mode="activate" />} />
      <Route path="/login/resetPassword" element={<ActivateRoute mode="reset" />} />
      <Route element={<RequireSession theme={theme} />}>
        <Route element={<CustomerF theme={theme} />}>
          <Route
            path="/graph/full"
            element={
              <Suspense fallback={<DelayedFallback delayMs={180}><div className="empty" role="status"><p>กำลังโหลดกราฟ…</p></div></DelayedFallback>}>
                <GraphFullScreen />
              </Suspense>
            }
          />
          <Route path="/graph/power" element={<Navigate to="/graph?k=power" replace />} />
          <Route path="/start" element={<StartScreen />} />
          <Route element={<PersistentShellLayout />}>
            <Route path="/pond" element={<PondIndex />} />
            <Route path="/pond/:pondId" element={<PondRoute />}>
              <Route path="water/:kind" element={<WaterRoute />} />
              <Route path="pump" element={<PumpScreen />} />
              <Route path="working/:job" element={<WorkingScreen />} />
              <Route path="cooling" element={<CoolingScreen />} />
              <Route path="wash" element={<WashScreen />} />
              <Route path="power" element={<PowerScreen />} />
            </Route>
            <Route path="/graph" element={<GraphScreen />} />
            <Route path="/alerts" element={<AlertsScreen tab="feed" />}>
              <Route path=":alarmId" element={<AlertDetailScreen />} />
            </Route>
            <Route path="/alerts/rules" element={<AlertsScreen tab="rules" />}>
              <Route path="new" element={<RuleEditScreen />} />
              <Route path=":ruleId" element={<RuleEditScreen />} />
            </Route>
            <Route path="/alerts/channels" element={<AlertsScreen tab="channels" />} />
            <Route path="/alerts/telegram" element={<TelegramLinkScreen />} />
            <Route path="/settings" element={<SettingsShell />}>
              <Route index element={<SettingsScreen />} />
              <Route path=":deviceId/safe" element={<SafeRangeScreen />} />
              <Route path=":deviceId/pump" element={<PumpTimerScreen />} />
              <Route path=":deviceId/wash" element={<WashTimerScreen />} />
              <Route path=":deviceId/guard" element={<GuardScreen />} />
              <Route path=":deviceId/wifi" element={<WifiScreen />} />
              <Route path=":deviceId/people" element={<PeopleRoute />} />
              <Route path=":deviceId/shop" element={<Navigate to="/settings/contact" replace />} />
              <Route path="notify" element={<NotifySettingsScreen />} />
              <Route path="notify/telegram" element={<TelegramLinkScreen backTo="/settings/notify" />} />
              <Route path="contact" element={<ShopInfoScreen />} />
              <Route path="phone" element={<PhoneScreen />} />
              <Route path="display" element={<DisplayScreen />} />
              <Route path="password" element={<PasswordScreen />} />
              <Route path="unit-price" element={<UnitPriceRoute />} />
            </Route>
          </Route>
        </Route>
        <Route
          element={
            <Suspense fallback={<DelayedFallback delayMs={180}><div className="f p-4" role="status" aria-busy="true">กำลังโหลด…</div></DelayedFallback>}>
              <LazyShopF theme={theme} />
            </Suspense>
          }
        >
          <Route element={<LazyRequireShop />}>
            <Route element={<PersistentShellLayout />}>
              <Route path="/shop" element={<LazyShopOverview />} />
              <Route path="/shop/ponds" element={<LazyShopOverview all />} />
              <Route path="/shop/pond/:deviceId" element={<LazyShopPond />}>
                <Route path="guard" element={<LazyShopGuard />} />
                <Route path="cooling" element={<LazyShopCooling />} />
                <Route path="rules" element={<LazyShopRules />} />
                <Route path="rules/new" element={<LazyShopRuleEdit />} />
                <Route path="rules/:ruleId" element={<LazyShopRuleEdit />} />
                <Route path="safe" element={<LazyShopSafeRange />} />
                <Route path="pump" element={<LazyShopPumpTimer />} />
                <Route path="wash" element={<LazyShopWashTimer />} />
                <Route path="wifi" element={<LazyShopWifi />} />
              </Route>
              <Route path="/shop/customers" element={<LazyShopCustomers />} />
              <Route path="/shop/customers/:userId" element={<LazyShopCustomers />} />
              <Route path="/shop/alerts" element={<LazyShopAlerts />} />
              <Route path="/shop/alerts/telegram" element={<LazyShopAlertsTelegram />} />
              <Route path="/shop/alerts/:alarmId" element={<LazyShopAlerts />} />
              <Route path="/shop/add" element={<LazyShopAdd />} />
              <Route path="/shop/add/safe/:deviceId" element={<LazyShopAddSafe />} />
              <Route path="/shop/firmware" element={<Navigate to="/shop/settings/firmware" replace />} />
              <Route path="/shop/settings" element={<LazyShopSettings />}>
                <Route index element={<LazyShopSettingsIndex />} />
                <Route path="firmware" element={<LazyShopFirmware />} />
                <Route path="roles" element={<LazyShopRoles />} />
                <Route path="notify" element={<LazyShopNotify />} />
                <Route path="notify/telegram" element={<LazyShopNotifyTelegram />} />
                <Route path="display" element={<LazyShopDisplay />} />
                <Route path="password" element={<LazyShopPassword />} />
                <Route element={<LazyRequireShop ownerOnly />}>
                  <Route path="techs" element={<LazyShopTechs />} />
                  <Route path="info" element={<LazyShopInfo />} />
                </Route>
              </Route>
            </Route>
          </Route>
        </Route>
        <Route path="/" element={<HomeRedirect />} />
        {/* the old addresses did not say which pond: back to the settings, where it is chosen */}
        {['pump', 'safe', 'guard', 'wifi', 'wash', 'people', 'shop'].map((old) => (
          <Route key={old} path={`/settings/${old}`} element={<Navigate to="/settings" replace />} />
        ))}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>,
  )
}

export function createAppRouter({ theme, initialEntries }: { theme?: ThemeChoice; initialEntries?: string[] } = {}): AppRouter {
  const routes = appRouteObjects(theme)
  return initialEntries ? createMemoryRouter(routes, { initialEntries }) : createBrowserRouter(routes)
}
