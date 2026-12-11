import { createContext, useContext, type ReactNode } from 'react'
import { usePond, type PondLive } from './usePond'

export type PondLiveValue = PondLive & { pondId: string; name: string }

const PondLiveContext = createContext<PondLiveValue | null>(null)

/** The one live link of the open pond (doc 5 section 9): the pond page and its child pages (on the computer, its
 *  Drawer) read it from here, so they never open a second WebSocket, and a resize never reopens it. */
export function PondLiveProvider({ pondId, name, children }: { pondId: string; name: string; children: ReactNode }) {
  // usePond hands back a new object every render (its clock ticks each second), so there is nothing to memo here
  const live = usePond(pondId)
  return <PondLiveContext.Provider value={{ ...live, pondId, name }}>{children}</PondLiveContext.Provider>
}

/** Throws outside a PondLiveProvider: a page that would quietly open its own link is a bug to find now. */
export function usePondLive(): PondLiveValue {
  const v = useContext(PondLiveContext)
  if (!v) throw new Error('usePondLive needs a <PondLiveProvider> above it')
  return v
}
