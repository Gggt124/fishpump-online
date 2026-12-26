import { useQueryClient } from '@tanstack/react-query'
import { useContext, createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { UNSAFE_NavigationContext } from 'react-router'
import { safeShopBack } from '@/app/safeFrom'
import { bypassUnsavedGuard } from '@/app/unsaved'
import { isBlockedRole, roleOf, type Role } from '@/domain/permissions'
import { resetCommandWaits } from '@/pond/commandWait'
import { resetJobs } from '@/pond/jobs'
import { resetPondCache } from '@/pond/pondStore'
import { clearLastPond } from '@/pond/usePonds'
import { clearGraphPrefs } from '@/screens/graph/graphHelpers'
import { clearDisplayCache } from '@/settings/useDisplay'
import type { ImpersonationMeta } from '@/tb/client'
import { useTb } from '@/tb/context'
import { clearImpersonationCaches, setImpersonatingSession } from '@/tb/impersonateStorage'
import type { TbUser } from '@/tb/types'

/** matches AddPondScreen sessionStorage key without pulling the lazy chunk into the main bundle */
const ADD_POND_DRAFT_KEY = 'fp.add'

function clearAddPondDraft() {
  try {
    sessionStorage.removeItem(ADD_POND_DRAFT_KEY)
  } catch {
    // nothing stored we could reach
  }
}

/** error: ThingsBoard could not be reached to ask who is signed in */
type Status = 'loading' | 'signedIn' | 'signedOut' | 'error'

interface Session {
  status: Status
  user: TbUser | null
  role: Role | null
  /** archived technician accounts cannot use the app until the flag is turned off */
  blocked: boolean
  /** true right after signing in on this page, so the login page can finish its animation */
  fresh: boolean
  /** true when the user pressed Sign Out intentionally (so login does not remember the previous route) */
  signedOutByUser: boolean
  impersonation: ImpersonationMeta | null
  impersonationNotice: string | null
  clearImpersonationNotice(): void
  pendingShopReturn: string | null
  clearPendingShopReturn(): void
  loginNotice: string | null
  clearLoginNotice(): void
  setUser(u: TbUser): void
  updateUser(u: TbUser): void
  startImpersonation(userId: string, meta: Omit<ImpersonationMeta, 'userId'>): Promise<{ ok: true; user: TbUser } | { ok: false; error: unknown }>
  stopImpersonation(opts?: { notice?: string; navigateBack?: boolean }): Promise<{ ok: boolean; returnTo: string }>
  signOut(): void
  /** ask ThingsBoard again after an error */
  retry(): void
}

const SessionContext = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const tb = useTb()
  const qc = useQueryClient()
  const navCtx = useContext(UNSAFE_NavigationContext)
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUserState] = useState<TbUser | null>(null)
  const [fresh, setFresh] = useState(false)
  const [signedOutByUser, setSignedOutByUser] = useState(false)
  const [impersonation, setImpersonationState] = useState<ImpersonationMeta | null>(() => tb.impersonation())
  const [impersonationNotice, setImpersonationNotice] = useState<string | null>(null)
  const [pendingShopReturn, setPendingShopReturn] = useState<string | null>(null)
  const [loginNotice, setLoginNotice] = useState<string | null>(null)
  const manualLogoutRef = useRef(false)
  const impersonationRef = useRef<ImpersonationMeta | null>(impersonation)

  const setImpersonation = useCallback((meta: ImpersonationMeta | null) => {
    impersonationRef.current = meta
    setImpersonatingSession(meta !== null)
    setImpersonationState(meta)
  }, [])

  const clearAppCaches = useCallback((opts: { preserveLocal: boolean }) => {
    void qc.cancelQueries()
    qc.clear()
    resetJobs()
    resetCommandWaits()
    resetPondCache()
    clearGraphPrefs()
    clearAddPondDraft()
    clearImpersonationCaches()
    if (!opts.preserveLocal) {
      clearDisplayCache()
      clearLastPond()
    }
  }, [qc])

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    tb.currentUser().then(
      (u) => {
        if (!live) return
        const meta = tb.impersonation()
        setImpersonation(u ? meta : null)
        if (u) {
          manualLogoutRef.current = false
          setSignedOutByUser(false)
        }
        setUserState(u)
        setStatus(u ? 'signedIn' : 'signedOut')
      },
      () => {
        if (live) setStatus('error')
      },
    )
    return () => {
      live = false
    }
  }, [tb, attempt, setImpersonation])

  const stopImpersonation = useCallback(
    async (opts?: { notice?: string; navigateBack?: boolean }): Promise<{ ok: boolean; returnTo: string }> => {
      const currentMeta = tb.impersonation() ?? impersonationRef.current
      const returnTo = safeShopBack({ backTo: currentMeta?.returnTo })
      const owner = await tb.exitImpersonation()
      setImpersonation(null)
      clearAppCaches({ preserveLocal: true })
      if (owner) {
        if (opts?.navigateBack) {
          setPendingShopReturn(returnTo)
          if (navCtx?.navigator) {
            bypassUnsavedGuard()
            navCtx.navigator.replace(returnTo)
          }
        }
        setUserState(owner)
        setStatus('signedIn')
        if (opts?.notice) setImpersonationNotice(opts.notice)
        return { ok: true, returnTo }
      }
      setPendingShopReturn(null)
      setUserState(null)
      setFresh(false)
      setLoginNotice('เซสชันเจ้าของหมดอายุ กรุณาเข้าสู่ระบบใหม่')
      setStatus('signedOut')
      return { ok: false, returnTo }
    },
    [tb, clearAppCaches, navCtx, setImpersonation],
  )

  const startImpersonation = useCallback(
    async (userId: string, meta: Omit<ImpersonationMeta, 'userId'>) => {
      try {
        const customer = await tb.enterImpersonation(userId, meta)
        const activeMeta = tb.impersonation() ?? { ...meta, userId }
        setImpersonation(activeMeta)
        setImpersonationNotice(null)
        setLoginNotice(null)
        clearAppCaches({ preserveLocal: true })
        setUserState(customer)
        setFresh(false)
        setStatus('signedIn')
        return { ok: true as const, user: customer }
      } catch (error) {
        return { ok: false as const, error }
      }
    },
    [tb, clearAppCaches, setImpersonation],
  )

  useEffect(
    () =>
      tb.onLogout((reason) => {
        if (reason === 'auth_lost' && (tb.impersonation() !== null || impersonationRef.current !== null)) {
          void stopImpersonation({ notice: 'เซสชันลูกค้าหมดอายุ กลับหน้าร้านแล้ว', navigateBack: true })
          return
        }
        const manual = manualLogoutRef.current
        manualLogoutRef.current = false
        setImpersonation(null)
        setImpersonationNotice(null)
        setSignedOutByUser(manual)
        setUserState(null)
        setFresh(false)
        setStatus('signedOut')
        clearAppCaches({ preserveLocal: false })
      }),
    [tb, clearAppCaches, stopImpersonation, setImpersonation],
  )

  const retry = useCallback(() => {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }, [])

  const setUser = useCallback((u: TbUser) => {
    manualLogoutRef.current = false
    setSignedOutByUser(false)
    setUserState(u)
    setFresh(true)
    setStatus('signedIn')
  }, [])

  const updateUser = useCallback((u: TbUser) => {
    setUserState(u)
  }, [])

  const clearImpersonationNotice = useCallback(() => setImpersonationNotice(null), [])
  const clearPendingShopReturn = useCallback(() => setPendingShopReturn(null), [])
  const clearLoginNotice = useCallback(() => setLoginNotice(null), [])

  const signOut = useCallback(() => {
    if (impersonationRef.current !== null) {
      void stopImpersonation()
      return
    }
    manualLogoutRef.current = true
    tb.logout()
  }, [tb, stopImpersonation])

  const value = useMemo<Session>(
    () => {
      const role = user ? roleOf(user) : null
      return {
        status,
        user,
        role,
        blocked: isBlockedRole(role),
        fresh,
        signedOutByUser,
        impersonation,
        impersonationNotice,
        clearImpersonationNotice,
        pendingShopReturn,
        clearPendingShopReturn,
        loginNotice,
        clearLoginNotice,
        setUser,
        updateUser,
        startImpersonation,
        stopImpersonation,
        signOut,
        retry,
      }
    },
    [
      status,
      user,
      fresh,
      signedOutByUser,
      impersonation,
      impersonationNotice,
      clearImpersonationNotice,
      pendingShopReturn,
      clearPendingShopReturn,
      loginNotice,
      clearLoginNotice,
      setUser,
      updateUser,
      startImpersonation,
      stopImpersonation,
      signOut,
      retry,
    ],
  )
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession outside SessionProvider')
  return s
}
