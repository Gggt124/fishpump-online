import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router'
import { LoginScreen } from '@/screens/login/LoginScreen'
import { SetPasswordScreen } from '@/screens/login/SetPasswordScreen'
import { AlertDetailScreen } from '@/screens/alerts/AlertDetailScreen'
import { AlertsScreen } from '@/screens/alerts/AlertsScreen'
import { GraphScreen } from '@/screens/graph/GraphScreen'
import { PondIndex } from '@/screens/pond/PondIndex'
import { PondScreen } from '@/screens/pond/PondScreen'
import { CoolingScreen } from '@/screens/pond/CoolingScreen'
import { PumpScreen } from '@/screens/pond/PumpScreen'
import { WorkingScreen } from '@/screens/pond/WorkingScreen'
import { DisplayScreen } from '@/screens/settings/DisplayScreen'
import { GuardScreen } from '@/screens/settings/GuardScreen'
import { PumpTimerScreen } from '@/screens/settings/PumpTimerScreen'
import { WifiScreen } from '@/screens/settings/WifiScreen'
import { SafeRangeScreen } from '@/screens/settings/SafeRangeScreen'
import { SettingsScreen } from '@/screens/settings/SettingsScreen'
import type { Role } from '@/domain/permissions'
import { TEXT_SCALE, type ThemeChoice } from '@/settings/display'
import { DisplayProvider, useDisplay } from '@/settings/useDisplay'
import { AddPondScreen } from '@/screens/shop/AddPondScreen'
import { CustomersScreen } from '@/screens/shop/CustomersScreen'
import { FirmwareScreen } from '@/screens/shop/FirmwareScreen'
import { OverviewScreen } from '@/screens/shop/OverviewScreen'
import { ShopPondScreen } from '@/screens/shop/ShopPondScreen'
import { RequireShop, ShopShell, type ShopPage } from '@/screens/shop/ShopShell'
import { SessionProvider, useSession } from '@/session'
import type { TbClient } from '@/tb/client'
import { TbProvider } from '@/tb/context'
import { LoadError, Splash, ThemeProvider } from '@/theme'

/** `theme`, when given, beats the user's saved theme (tests use it to force one). */
export default function App({ tb, theme }: { tb: TbClient; theme?: ThemeChoice }) {
  const [qc] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 10_000, networkMode: 'always' } } }),
  )
  return (
    <QueryClientProvider client={qc}>
      <TbProvider client={tb}>
        <SessionProvider>
          <AppRoutes theme={theme} />
        </SessionProvider>
      </TbProvider>
    </QueryClientProvider>
  )
}

function RequireSession({ theme }: { theme?: ThemeChoice }) {
  const { status, retry } = useSession()
  if (status === 'loading') return <ThemeProvider theme={theme ?? 'light'}><Splash /></ThemeProvider>
  if (status === 'error') return <ThemeProvider theme={theme ?? 'light'}><LoadError title="ติดต่อเซิร์ฟเวอร์ไม่ได้" onRetry={retry} /></ThemeProvider>
  if (status === 'signedOut') return <Navigate to="/login" replace />
  return (
    <DisplayProvider>
      <SignedInShell theme={theme} />
    </DisplayProvider>
  )
}

function SignedInShell({ theme }: { theme?: ThemeChoice }) {
  const { display } = useDisplay()
  // the root font size is the user's text size, but only inside the app (login keeps its own)
  useEffect(() => {
    document.documentElement.style.fontSize = TEXT_SCALE[display.textSize]
    return () => {
      document.documentElement.style.fontSize = ''
    }
  }, [display.textSize])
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

/** Until the real screens arrive, each shop address shows its frame and title only. */
function ShopPlaceholder({ page, title }: { page: ShopPage; title: string }) {
  return <ShopShell page={page} title={title}>{null}</ShopShell>
}

function AppRoutes({ theme }: { theme?: ThemeChoice }) {
  const s = useSession()
  const login =
    s.status === 'loading' ? <ThemeProvider theme="light"><Splash /></ThemeProvider>
      : s.status === 'error' ? <ThemeProvider theme="light"><LoadError title="ติดต่อเซิร์ฟเวอร์ไม่ได้" onRetry={s.retry} /></ThemeProvider>
      : s.status === 'signedIn' && !s.fresh ? <Navigate to={homeOf(s.role)} replace />
        : <LoginScreen onSignedIn={s.setUser} />
  return (
    <Routes>
      <Route path="/login" element={login} />
      <Route path="/login/createPassword" element={<SetPasswordScreen mode="activate" onSignedIn={s.setUser} />} />
      <Route path="/login/resetPassword" element={<SetPasswordScreen mode="reset" onSignedIn={s.setUser} />} />
      <Route element={<RequireSession theme={theme} />}>
        <Route path="/" element={<Navigate to={homeOf(s.role)} replace />} />
        <Route element={<RequireShop />}>
          <Route path="/shop" element={<OverviewScreen />} />
          <Route path="/shop/ponds" element={<OverviewScreen all />} />
          <Route path="/shop/pond/:deviceId" element={<ShopPondScreen />} />
          <Route path="/shop/customers" element={<CustomersScreen />} />
          <Route path="/shop/add" element={<AddPondScreen />} />
          <Route path="/shop/firmware" element={<FirmwareScreen />} />
        </Route>
        <Route element={<RequireShop ownerOnly />}>
          <Route path="/shop/settings" element={<ShopPlaceholder page="settings" title="ตั้งค่าร้าน" />} />
        </Route>
        <Route path="/pond" element={<PondIndex />} />
        <Route path="/pond/:deviceId" element={<PondScreen />} />
        <Route path="/pond/:deviceId/pump" element={<PumpScreen />} />
        <Route path="/pond/:deviceId/cooling" element={<CoolingScreen />} />
        <Route path="/pond/:deviceId/working/:job" element={<WorkingScreen />} />
        <Route path="/graph" element={<GraphScreen kind="water" />} />
        <Route path="/graph/power" element={<GraphScreen kind="power" />} />
        <Route path="/alerts" element={<AlertsScreen />} />
        <Route path="/alerts/:alarmId" element={<AlertDetailScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="/settings/display" element={<DisplayScreen />} />
        <Route path="/settings/:deviceId/pump" element={<PumpTimerScreen />} />
        <Route path="/settings/:deviceId/safe" element={<SafeRangeScreen />} />
        <Route path="/settings/:deviceId/guard" element={<GuardScreen />} />
        <Route path="/settings/:deviceId/wifi" element={<WifiScreen />} />
        {/* the old addresses did not say which pond: back to the settings, where it is chosen */}
        {['pump', 'safe', 'guard', 'wifi'].map((old) => (
          <Route key={old} path={`/settings/${old}`} element={<Navigate to="/settings" replace />} />
        ))}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
