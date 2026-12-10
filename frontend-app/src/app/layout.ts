import { createContext, useContext, useSyncExternalStore } from 'react'

export type Layout = 'phone' | 'narrow' | 'desk'

const NARROW = '(min-width: 768px)'
const DESK = '(min-width: 1024px)'

/** Set by FRoot's forceLayout (the /_ui page); wins over the viewport. */
export const LayoutContext = createContext<Layout | null>(null)

function subscribe(cb: () => void) {
  const a = window.matchMedia(NARROW)
  const b = window.matchMedia(DESK)
  a.addEventListener?.('change', cb)
  b.addEventListener?.('change', cb)
  return () => {
    a.removeEventListener?.('change', cb)
    b.removeEventListener?.('change', cb)
  }
}

function snapshot(): Layout {
  if (window.matchMedia(DESK).matches) return 'desk'
  return window.matchMedia(NARROW).matches ? 'narrow' : 'phone'
}

/** phone below 768, narrow at 768-1023, desk from 1024 (doc 1 section 11). */
export function useLayout(): Layout {
  const viewport = useSyncExternalStore(subscribe, snapshot, () => 'phone' as Layout)
  return useContext(LayoutContext) ?? viewport
}
