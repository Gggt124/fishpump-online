import { createContext, useContext, type ReactNode } from 'react'
import type { NotifyClient } from './client'

const NotifyContext = createContext<NotifyClient | null>(null)

export function NotifyProvider({ client, children }: { client: NotifyClient; children: ReactNode }) {
  return <NotifyContext.Provider value={client}>{children}</NotifyContext.Provider>
}

export function useNotifyClient(): NotifyClient {
  const client = useContext(NotifyContext)
  if (!client) throw new Error('useNotifyClient needs a <NotifyProvider> above it')
  return client
}
