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
import type { Role } from '@/domain/permissions'
import { TEXT_SCALE, type ThemeChoice } from '@/settings/display'
import { DisplayProvider, useDisplay } from '@/settings/useDisplay'
import { SessionProvider, useSession } from '@/app/session'
import { safeFrom } from '@/app/safeFrom'
import { CustomerF } from '@/app/shells/CustomerF'
import { BlockedScreen, LoadError, Splash } from '@/app/AppStatus'
import { archived } from '@/app/features'

const paneLoading = <div className="empty" role="status" aria-busy="true"><p>กำลังโหลด…</p></div>

function lazyRoute<P extends object>(load: () => Promise<ComponentType<P>>, fallback: ReactNode = paneLoading) {
  const Comp = lazy(() => load().then((c) => ({ default: c })))
  return function LazyRoute(props: P) {
    return (
      <Suspense fallback={fallback}>
        <Comp {...props} />
      </Suspense>
    )
  }
}

const loadAlertsScreen = () => import('@/screens/alerts/AlertsScreen').then((m) => m.AlertsScreen)
const loadGraphScreen = () => import('@/screens/graph/GraphScreen').then((m) => m.GraphScreen)
const loadSettingsShell = () => import('@/screens/settings/SettingsShell').then((m) => m.SettingsShell)
const loadSettingsScreen = () => import('@/screens/settings/SettingsScreen').then((m) => m.SettingsScreen)
const loadShopRoutes = () => import('./shopRoutes')

const LoginScreen = lazyRoute(() => import('@/screens/login/LoginScreen').then((m) => m.LoginScreen), <Splash theme="light" />)
const SetPasswordScreen = lazyRoute(() => import('@/screens/login/SetPasswordScreen').then((m) => m.SetPasswordScreen), <Splash theme="light" />)
const AlertDetailScreen = lazyRoute(() => import('@/screens/alerts/AlertDetailScreen').then((m) => m.AlertDetailScreen))
const AlertsScreen = lazyRoute(loadAlertsScreen)
const RuleEditScreen = lazyRoute(() => import('@/screens/alerts/RuleEditScreen').then((m) => m.RuleEditScreen))
const TelegramLinkScreen = lazyRoute(() => import('@/screens/alerts/TelegramLinkScreen').then((m) => m.TelegramLinkScreen))
const GraphScreen = lazyRoute(loadGraphScreen)
const StartScreen = lazyRoute(() => import('@/screens/start/StartScreen').then((m) => m.StartScreen))
const SettingsShell = lazyRoute(loadSettingsShell)
const SettingsScreen = lazyRoute(loadSettingsScreen)
const SafeRangeScreen = lazyRoute(() => import('@/screens/settings/SafeRangeScreen').then((m) => m.SafeRangeScreen))
const PumpTimerScreen = lazyRoute(() => import('@/screens/settings/PumpTimerScreen').then((m) => m.PumpTimerScreen))
const WashTimerScreen = lazyRoute(() => import('@/screens/settings/WashTimerScreen').then((m) => m.WashTimerScreen))
const GuardScreen = lazyRoute(() => import('@/screens/settings/GuardScreen').then((m) => m.GuardScreen))
const WifiScreen = lazyRoute(() => import('@/screens/settings/WifiScreen').then((m) => m.WifiScreen))
const PeopleScreen = lazyRoute(() => import('@/screens/settings/PeopleScreen').then((m) => m.PeopleScreen))
const ShopInfoScreen = lazyRoute(() => import('@/screens/settings/ShopInfoScreen').then((m) => m.ShopInfoScreen))
const PhoneScreen = lazyRoute(() => import('@/screens/settings/PhoneScreen').then((m) => m.PhoneScreen))
const DisplayScreen = lazyRoute(() => import('@/screens/settings/DisplayScreen').then((m) => m.DisplayScreen))
const PasswordScreen = lazyRoute(() => import('@/screens/settings/PasswordPanel').then((m) => m.PasswordScreen))
const UnitPriceScreen = lazyRoute(() => import('@/screens/settings/UnitPricePanel').then((m) => m.UnitPriceScreen))

function UnitPriceRoute() {
  if (archived('powerCost')) return <Navigate to="/settings" replace />
  return <UnitPriceScreen />
}

const GraphFullScreen = lazy(() => import('@/screens/graph/GraphFullScreen'))
const LazyShopF = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopF })))
const LazyRequireShop = lazy(() => loadShopRoutes().then((m) => ({ default: m.RequireShop })))
const LazyShopOverview = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopOverviewRoute })))
const LazyShopPond = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopPondRoute })))
const LazyShopGuard = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopGuardRoute })))
const LazyShopCooling = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopCoolingRoute })))
const LazyShopRules = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopRulesRoute })))
const LazyShopRuleEdit = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopRuleEditRoute })))
const LazyShopCustomers = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopCustomersRoute })))
const LazyShopAdd = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopAddRoute })))
const LazyShopFirmware = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopFirmwareRoute })))
const LazyShopSettings = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopSettingsRoute })))
const LazyShopSettingsIndex = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopSettingsIndexRoute })))
const LazyShopTechs = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopTechsRoute })))
const LazyShopInfo = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopInfoRoute })))
const LazyShopRoles = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopRolesRoute })))
const LazyShopNotify = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopNotifyRoute })))
const LazyShopDisplay = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopDisplayRoute })))
const LazyShopPassword = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopPasswordRoute })))
const LazyShopAlerts = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopAlertsRoute })))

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
  const { status, retry, blocked, signOut } = useSession()
  const location = useLocation()
  if (status === 'loading') return <Splash theme={theme} />
  if (status === 'error') return <LoadError title="ติดต่อเซิร์ฟเวอร์ไม่ได้" onRetry={retry} theme={theme} />
  if (status === 'signedOut') {
    const from = safeFrom(`${location.pathname}${location.search}${location.hash}`)
    return <Navigate to="/login" replace state={from ? { from } : undefined} />
  }
  if (blocked) return <BlockedScreen onSignOut={signOut} theme={theme} />
  return (
    <DisplayProvider>
      <SignedInShell />
    </DisplayProvider>
  )
}

export function shouldPreloadRoutes(): boolean {
  if (typeof navigator === 'undefined') return false
  return (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData !== true
}

export function preloadMainRoutes(role: Role | null): void {
  if (!role || !shouldPreloadRoutes()) return
  const loaders: Array<() => Promise<unknown>> =
    role === 'owner' || (!archived('shopStaff') && role === 'technician')
      ? [loadShopRoutes, loadGraphScreen, loadAlertsScreen, loadSettingsShell]
      : [loadGraphScreen, loadAlertsScreen, loadSettingsShell, loadSettingsScreen]
  for (const load of loaders) {
    void load().catch(() => {})
  }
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
      const id = w.requestIdleCallback(run, { timeout: 2000 })
      return () => w.cancelIdleCallback?.(id)
    }
    const id = window.setTimeout(run, 800)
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
  if (s.status === 'loading') return <Splash theme="light" />
  if (s.status === 'error') return <LoadError title="ติดต่อเซิร์ฟเวอร์ไม่ได้" onRetry={s.retry} theme="light" />
  if (s.status === 'signedIn' && !s.fresh) return <Navigate to={from ?? '/'} replace />
  return <LoginScreen onSignedIn={s.setUser} redirectTo={from ?? '/'} />
}

function ActivateRoute({ mode }: { mode: 'activate' | 'reset' }) {
  const { setUser } = useSession()
  return <SetPasswordScreen mode={mode} onSignedIn={setUser} />
}

function HomeRedirect() {
  const { role } = useSession()
  const { display, ready, failed, onboardedAt } = useDisplay()
  if (role === 'customer') {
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
          <Route
            path="/graph/full"
            element={
              <Suspense fallback={<div className="empty" role="status"><p>กำลังโหลดกราฟ…</p></div>}>
                <GraphFullScreen />
              </Suspense>
            }
          />
          <Route path="/graph/power" element={<Navigate to="/graph?k=power" replace />} />
          <Route path="/alerts" element={<AlertsScreen tab="feed" />}>
            <Route path=":alarmId" element={<AlertDetailScreen />} />
          </Route>
          <Route path="/alerts/rules" element={<AlertsScreen tab="rules" />}>
            <Route path="new" element={<RuleEditScreen />} />
            <Route path=":ruleId" element={<RuleEditScreen />} />
          </Route>
          <Route path="/alerts/channels" element={<AlertsScreen tab="channels" />} />
          <Route path="/alerts/telegram" element={<TelegramLinkScreen />} />
          <Route path="/start" element={<StartScreen />} />
          <Route path="/settings" element={<SettingsShell />}>
            <Route index element={<SettingsScreen />} />
            <Route path=":deviceId/safe" element={<SafeRangeScreen />} />
            <Route path=":deviceId/pump" element={<PumpTimerScreen />} />
            <Route path=":deviceId/wash" element={<WashTimerScreen />} />
            <Route path=":deviceId/guard" element={<GuardScreen />} />
            <Route path=":deviceId/wifi" element={<WifiScreen />} />
            <Route path=":deviceId/people" element={<PeopleScreen />} />
            <Route path=":deviceId/shop" element={<Navigate to="/settings/contact" replace />} />
            <Route path="contact" element={<ShopInfoScreen />} />
            <Route path="phone" element={<PhoneScreen />} />
            <Route path="display" element={<DisplayScreen />} />
            <Route path="password" element={<PasswordScreen />} />
            <Route path="unit-price" element={<UnitPriceRoute />} />
          </Route>
        </Route>
        <Route
          element={
            <Suspense fallback={<div className="f p-4" role="status" aria-busy="true">กำลังโหลด…</div>}>
              <LazyShopF theme={theme} />
            </Suspense>
          }
        >
          <Route element={<LazyRequireShop />}>
            <Route path="/shop" element={<LazyShopOverview />} />
            <Route path="/shop/ponds" element={<LazyShopOverview all />} />
            <Route path="/shop/pond/:deviceId" element={<LazyShopPond />}>
              <Route path="guard" element={<LazyShopGuard />} />
              <Route path="cooling" element={<LazyShopCooling />} />
              <Route path="rules" element={<LazyShopRules />} />
              <Route path="rules/new" element={<LazyShopRuleEdit />} />
              <Route path="rules/:ruleId" element={<LazyShopRuleEdit />} />
            </Route>
            <Route path="/shop/customers" element={<LazyShopCustomers />} />
            <Route path="/shop/customers/:userId" element={<LazyShopCustomers />} />
            <Route path="/shop/alerts" element={<LazyShopAlerts />} />
            <Route path="/shop/alerts/:alarmId" element={<LazyShopAlerts />} />
            <Route path="/shop/add" element={<LazyShopAdd />} />
            <Route path="/shop/firmware" element={<Navigate to="/shop/settings/firmware" replace />} />
            <Route path="/shop/settings" element={<LazyShopSettings />}>
              <Route index element={<LazyShopSettingsIndex />} />
              <Route path="firmware" element={<LazyShopFirmware />} />
              <Route path="roles" element={<LazyShopRoles />} />
              <Route path="notify" element={<LazyShopNotify />} />
              <Route path="display" element={<LazyShopDisplay />} />
              <Route path="password" element={<LazyShopPassword />} />
              <Route element={<LazyRequireShop ownerOnly />}>
                <Route path="techs" element={<LazyShopTechs />} />
                <Route path="info" element={<LazyShopInfo />} />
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
