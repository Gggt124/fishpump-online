import { useSyncExternalStore } from 'react'

const WIDE = '(min-width: 1024px)'

function subscribe(cb: () => void) {
  const mq = window.matchMedia(WIDE)
  mq.addEventListener?.('change', cb)
  return () => mq.removeEventListener?.('change', cb)
}

/** True on a computer-sized screen: the shop gets its side menu there and bottom tabs below. */
export function useWide(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false)
}
