import { createContext, useContext, type ReactNode } from 'react'
import type { TbClient } from './client'

const TbContext = createContext<TbClient | null>(null)

export function TbProvider({ client, children }: { client: TbClient; children: ReactNode }) {
  return <TbContext.Provider value={client}>{children}</TbContext.Provider>
}

export function useTb(): TbClient {
  const tb = useContext(TbContext)
  if (!tb) throw new Error('useTb outside TbProvider')
  return tb
}
