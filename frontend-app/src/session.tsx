import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { roleOf, type Role } from '@/domain/permissions'
import { resetJobs } from '@/pond/jobs'
import { useTb } from '@/tb/context'
import type { TbUser } from '@/tb/types'

type Status = 'loading' | 'signedIn' | 'signedOut'

interface Session {
  status: Status
  user: TbUser | null
  role: Role | null
  /** true right after signing in on this page, so the login page can finish its animation */
  fresh: boolean
  setUser(u: TbUser): void
  signOut(): void
}

const SessionContext = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const tb = useTb()
  const qc = useQueryClient()
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUserState] = useState<TbUser | null>(null)
  const [fresh, setFresh] = useState(false)

  useEffect(() => {
    let live = true
    void tb.currentUser().then((u) => {
      if (!live) return
      setUserState(u)
      setStatus(u ? 'signedIn' : 'signedOut')
    })
    const off = tb.onLogout(() => {
      setUserState(null)
      setFresh(false)
      setStatus('signedOut')
      qc.clear()
      resetJobs()
    })
    return () => {
      live = false
      off()
    }
  }, [tb, qc])

  const setUser = useCallback((u: TbUser) => {
    setUserState(u)
    setFresh(true)
    setStatus('signedIn')
  }, [])

  const signOut = useCallback(() => tb.logout(), [tb])

  const value = useMemo<Session>(
    () => ({ status, user, role: user ? roleOf(user) : null, fresh, setUser, signOut }),
    [status, user, fresh, setUser, signOut],
  )
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession outside SessionProvider')
  return s
}
