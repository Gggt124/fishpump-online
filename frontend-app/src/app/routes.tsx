import { lazy, Suspense, useEffect } from 'react'
import { createBrowserRouter, createMemoryRouter, createRoutesFromElements, Navigate, Outlet, Route, useLocation, type RouteObject } from 'react-router'
import { LoginScreen } from '@/screens/login/LoginScreen'
import { SetPasswordScreen } from '@/screens/login/SetPasswordScreen'
import { AlertDetailScreen } from '@/screens/alerts/AlertDetailScreen'
import { AlertsScreen } from '@/screens/alerts/AlertsScreen'
import { RuleEditScreen } from '@/screens/alerts/RuleEditScreen'
import { TelegramLinkScreen } from '@/screens/alerts/TelegramLinkScreen'
import { GraphScreen } from '@/screens/graph/GraphScreen'
import { PondIndex } from '@/screens/pond/PondIndex'
import { PondRoute, WaterRoute } from '@/screens/pond/PondRoute'
import { CoolingScreen } from '@/screens/pond/CoolingScreen'
import { WashScreen } from '@/screens/pond/WashScreen'
import { PowerScreen } from '@/screens/pond/PowerScreen'
import { PumpScreen } from '@/screens/pond/PumpScreen'
import { WorkingScreen } from '@/screens/pond/WorkingScreen'
import { PasswordScreen } from '@/screens/settings/PasswordPanel'
import { SettingsScreen } from '@/screens/settings/SettingsScreen'
import { SettingsShell } from '@/screens/settings/SettingsShell'
import { UnitPriceScreen } from '@/screens/settings/UnitPricePanel'
import { DisplayScreen } from '@/screens/settings/DisplayScreen'
import { GuardScreen } from '@/screens/settings/GuardScreen'
import { PeopleScreen } from '@/screens/settings/PeopleScreen'
import { PhoneScreen } from '@/screens/settings/PhoneScreen'
import { PumpTimerScreen } from '@/screens/settings/PumpTimerScreen'
import { SafeRangeScreen } from '@/screens/settings/SafeRangeScreen'
import { ShopInfoScreen } from '@/screens/settings/ShopInfoScreen'
import { WashTimerScreen } from '@/screens/settings/WashTimerScreen'
import { WifiScreen } from '@/screens/settings/WifiScreen'
import { StartScreen } from '@/screens/start/StartScreen'
import { needsOnboarding } from '@/domain/onboarding'
import type { Role } from '@/domain/permissions'
import { TEXT_SCALE, type ThemeChoice } from '@/settings/display'
import { DisplayProvider, useDisplay } from '@/settings/useDisplay'
import { SessionProvider, useSession } from '@/app/session'
import { safeFrom } from '@/app/safeFrom'
import { CustomerF } from '@/app/shells/CustomerF'
import { LoadError, Splash, ThemeProvider } from '@/app/theme'

const GraphFullScreen = lazy(() => import('@/screens/graph/GraphFullScreen'))
const LazyShopF = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopF })))
const LazyRequireShop = lazy(() => import('./shopRoutes').then((m) => ({ default: m.RequireShop })))
const LazyShopOverview = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopOverviewRoute })))
const LazyShopPond = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopPondRoute })))
const LazyShopGuard = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopGuardRoute })))
const LazyShopCooling = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopCoolingRoute })))
const LazyShopRules = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopRulesRoute })))
const LazyShopRuleEdit = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopRuleEditRoute })))
const LazyShopCustomers = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopCustomersRoute })))
const LazyShopAdd = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopAddRoute })))
const LazyShopFirmware = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopFirmwareRoute })))
const LazyShopSettings = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopSettingsRoute })))
const LazyShopSettingsIndex = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopSettingsIndexRoute })))
const LazyShopTechs = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopTechsRoute })))
const LazyShopInfo = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopInfoRoute })))
const LazyShopRoles = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopRolesRoute })))
const LazyShopNotify = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopNotifyRoute })))
const LazyShopDisplay = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopDisplayRoute })))
const LazyShopPassword = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopPasswordRoute })))
const LazyShopAlerts = lazy(() => import('./shopRoutes').then((m) => ({ default: m.ShopAlertsRoute })))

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
  const { status, retry } = useSession()
  const location = useLocation()
  if (status === 'loading') return <ThemeProvider theme={theme ?? 'light'}><Splash /></ThemeProvider>
  if (status === 'error') return <ThemeProvider theme={theme ?? 'light'}><LoadError title="ติดต่อเซิร์ฟเวอร์ไม่ได้" onRetry={retry} /></ThemeProvider>
  if (status === 'signedOut') {
    const from = safeFrom(`${location.pathname}${location.search}${location.hash}`)
    return <Navigate to="/login" replace state={from ? { from } : undefined} />
  }
  return (
    <DisplayProvider>
      <SignedInShell />
    </DisplayProvider>
  )
}

/** Above both looks: the root font size is the user's text size, but only inside the app (login keeps its own). */
function SignedInShell() {
  const { display } = useDisplay()
  useEffect(() => {
    document.documentElement.style.fontSize = TEXT_SCALE[display.textSize]
    return () => {
      document.documentElement.style.fontSize = ''
    }
  }, [display.textSize])
  return <Outlet />
}

/** The screens that have not moved to F yet keep the old `.ph` root (doc 5 section 10). */
function OldLook({ theme }: { theme?: ThemeChoice }) {
  const { display } = useDisplay()
  return (
    <ThemeProvider theme={theme ?? display.theme}>
      <Outlet />
    </ThemeProvider>
  )
}

/** Where a signed-in account starts: the shop for its staff, the pond for a customer. */
function homeOf(role: Role | null) {
  return role === 'owner' || role === 'technician' ? '/shop' : '/pond'
}

function LoginRoute() {
  const s = useSession()
  const location = useLocation()
  const from = safeFrom((location.state as { from?: unknown } | null)?.from)
  if (s.status === 'loading') return <ThemeProvider theme="light"><Splash /></ThemeProvider>
  if (s.status === 'error') return <ThemeProvider theme="light"><LoadError title="ติดต่อเซิร์ฟเวอร์ไม่ได้" onRetry={s.retry} /></ThemeProvider>
  if (s.status === 'signedIn' && !s.fresh) return <Navigate to={from ?? '/'} replace />
  return <LoginScreen onSignedIn={s.setUser} redirectTo={from ?? '/'} />
}

function ActivateRoute({ mode }: { mode: 'activate' | 'reset' }) {
  const { setUser } = useSession()
  return <SetPasswordScreen mode={mode} onSignedIn={setUser} />
}

function HomeRedirect() {
  const { role } = useSession()
  const { ready, failed, onboardedAt } = useDisplay()
  if (role === 'customer') {
    if (!ready && !failed) return <ThemeProvider theme="light"><Splash /></ThemeProvider>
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
            <Route path=":deviceId/shop" element={<ShopInfoScreen />} />
            <Route path="phone" element={<PhoneScreen />} />
            <Route path="display" element={<DisplayScreen />} />
            <Route path="password" element={<PasswordScreen />} />
            <Route path="unit-price" element={<UnitPriceScreen />} />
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
        <Route element={<OldLook theme={theme} />}>
          <Route path="/" element={<HomeRedirect />} />
          {/* the old addresses did not say which pond: back to the settings, where it is chosen */}
          {['pump', 'safe', 'guard', 'wifi', 'wash', 'people', 'shop'].map((old) => (
            <Route key={old} path={`/settings/${old}`} element={<Navigate to="/settings" replace />} />
          ))}
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>,
  )
}

export function createAppRouter({ theme, initialEntries }: { theme?: ThemeChoice; initialEntries?: string[] } = {}): AppRouter {
  const routes = appRouteObjects(theme)
  return initialEntries ? createMemoryRouter(routes, { initialEntries }) : createBrowserRouter(routes)
}
