import { createContext, useContext } from 'react'
import type { PondLive } from './usePond'

export type PondLiveValue = PondLive & { pondId: string; name: string }

/** Filled by PondLiveProvider (PondLive.tsx); kept apart so that file exports only its component. */
export const PondLiveContext = createContext<PondLiveValue | null>(null)

/** Throws outside a PondLiveProvider: a page that would quietly open its own link is a bug to find now. */
export function usePondLive(): PondLiveValue {
  const v = useContext(PondLiveContext)
  if (!v) throw new Error('usePondLive needs a <PondLiveProvider> above it')
  return v
}
