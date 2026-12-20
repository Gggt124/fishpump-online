import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { isBlockedRole, roleOf, type Role } from '@/domain/permissions'
import { resetCommandWaits } from '@/pond/commandWait'
import { resetJobs } from '@/pond/jobs'
import { resetPondCache } from '@/pond/pondStore'
import { clearDisplayCache } from '@/settings/useDisplay'
import { useTb } from '@/tb/context'
import type { TbUser } from '@/tb/types'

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
  setUser(u: TbUser): void
  updateUser(u: TbUser): void
  signOut(): void
  /** ask ThingsBoard again after an error */
  retry(): void
}

const SessionContext = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const tb = useTb()
  const qc = useQueryClient()
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUserState] = useState<TbUser | null>(null)
  const [fresh, setFresh] = useState(false)

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    tb.currentUser().then(
      (u) => {
        if (!live) return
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
  }, [tb, attempt])

  useEffect(
    () =>
      tb.onLogout(() => {
        setUserState(null)
        setFresh(false)
        setStatus('signedOut')
        qc.clear()
        resetJobs()
        resetCommandWaits()
        resetPondCache()
        clearDisplayCache()
      }),
    [tb, qc],
  )

  const retry = useCallback(() => {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }, [])

  const setUser = useCallback((u: TbUser) => {
    setUserState(u)
    setFresh(true)
    setStatus('signedIn')
  }, [])

  const updateUser = useCallback((u: TbUser) => {
    setUserState(u)
  }, [])

  const signOut = useCallback(() => tb.logout(), [tb])

  const value = useMemo<Session>(
    () => {
      const role = user ? roleOf(user) : null
      return { status, user, role, blocked: isBlockedRole(role), fresh, setUser, updateUser, signOut, retry }
    },
    [status, user, fresh, setUser, updateUser, signOut, retry],
  )
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession outside SessionProvider')
  return s
}
