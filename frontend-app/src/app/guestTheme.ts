import { useCallback, useState } from 'react'
import type { ThemeChoice } from '@/settings/display'
import { useResolvedTheme } from './resolvedTheme'

export const GUEST_THEME_KEY = 'fp.guest.theme'

function isLightOrDark(v: unknown): v is 'light' | 'dark' {
  return v === 'light' || v === 'dark'
}

/** Read the pre-login theme choice: explicit guest toggle, then last account theme on this device, else system. */
export function readGuestThemeChoice(): ThemeChoice {
  try {
    const guest = localStorage.getItem(GUEST_THEME_KEY)
    if (isLightOrDark(guest)) return guest
    const raw = localStorage.getItem('fp.display')
    if (raw) {
      const parsed = JSON.parse(raw) as { theme?: unknown } | null
      if (parsed?.theme === 'light' || parsed?.theme === 'dark' || parsed?.theme === 'system') {
        return parsed.theme
      }
    }
  } catch {
    // ignore storage / JSON errors
  }
  return 'system'
}

export function writeGuestTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(GUEST_THEME_KEY, theme)
  } catch {
    // ignore storage errors
  }
}

export function useGuestTheme(): { theme: 'light' | 'dark'; toggle: () => void } {
  const [choice, setChoice] = useState<ThemeChoice>(() => readGuestThemeChoice())
  const theme = useResolvedTheme(choice)
  const toggle = useCallback(() => {
    const next: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark'
    writeGuestTheme(next)
    setChoice(next)
  }, [theme])
  return { theme, toggle }
}
