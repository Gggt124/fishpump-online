import type { ReactNode } from 'react'
import { usePond } from './usePond'
import { PondLiveContext } from './usePondLive'

/** The one live link of the open pond (doc 5 section 9): the pond page and its child pages (on the computer, its
 *  Drawer) read it with usePondLive, so they never open a second WebSocket, and a resize never reopens it. */
export function PondLiveProvider({ pondId, name, children }: { pondId: string; name: string; children: ReactNode }) {
  // usePond hands back a new object every render (its clock ticks each second), so there is nothing to memo here
  const live = usePond(pondId)
  return <PondLiveContext.Provider value={{ ...live, pondId, name }}>{children}</PondLiveContext.Provider>
}
