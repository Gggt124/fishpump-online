import { useSyncExternalStore } from 'react'
import type { ThemeChoice } from '@/settings/display'

const DARK = '(prefers-color-scheme: dark)'

function subscribeDark(cb: () => void) {
  const mq = window.matchMedia(DARK)
  mq.addEventListener?.('change', cb)
  return () => mq.removeEventListener?.('change', cb)
}

function usePhoneIsDark(): boolean {
  return useSyncExternalStore(subscribeDark, () => window.matchMedia(DARK).matches, () => false)
}

/** Resolve `'system' | 'light' | 'dark'` against the host's color-scheme preference. */
export function useResolvedTheme(choice: ThemeChoice): 'light' | 'dark' {
  const phoneDark = usePhoneIsDark()
  return choice === 'system' ? (phoneDark ? 'dark' : 'light') : choice
}
