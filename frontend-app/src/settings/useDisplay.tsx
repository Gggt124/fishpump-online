import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from '@/ui/useReducedMotion'
import { useTb } from '@/tb/context'
import { DEFAULT_DISPLAY, parseDisplay, type Display } from './display'

const CACHE_KEY = 'fp.display'

interface Ctx {
  display: Display
  save(patch: Partial<Display>): Promise<'ok' | 'local_only'>
}

const Context = createContext<Ctx | null>(null)
const OUTSIDE: Ctx = { display: DEFAULT_DISPLAY, save: async () => 'local_only' }

function readCache(): Display {
  try {
    const s = localStorage.getItem(CACHE_KEY)
    return parseDisplay(s ? JSON.parse(s) : null)
  } catch {
    return DEFAULT_DISPLAY
  }
}

/** Called when the session ends, so the next person on this phone starts from their own settings. */
export function clearDisplayCache() {
  try {
    localStorage.removeItem(CACHE_KEY)
  } catch {
    // nothing stored we could reach
  }
}

function writeCache(d: Display) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(d))
  } catch {
    // private mode or full storage: the account copy still holds it
  }
}

/** The signed-in user's display settings: the phone's copy shows at once, ThingsBoard's copy wins when it arrives. */
export function DisplayProvider({ children }: { children: ReactNode }) {
  const tb = useTb()
  const [display, setDisplay] = useState<Display>(readCache)
  const changed = useRef(false)
  const latest = useRef(display)

  useEffect(() => {
    let live = true
    tb.userSettings().then(
      (s) => {
        if (!live || changed.current) return
        // no saved settings (a new user, or a phone another user used before): the defaults, not the cached copy
        const d = parseDisplay(s?.fishpump)
        latest.current = d
        setDisplay(d)
        writeCache(d)
      },
      () => {}, // offline: keep the phone's copy
    )
    return () => {
      live = false
    }
  }, [tb])

  const save = useCallback(
    async (patch: Partial<Display>) => {
      changed.current = true
      const next = parseDisplay({ ...latest.current, ...patch })
      latest.current = next
      setDisplay(next)
      writeCache(next)
      try {
        await tb.saveUserSettings({ fishpump: next })
        return 'ok' as const
      } catch {
        return 'local_only' as const
      }
    },
    [tb],
  )

  return <Context.Provider value={{ display, save }}>{children}</Context.Provider>
}

/** Outside the provider (login) the defaults apply and nothing is saved. */
export function useDisplay(): Ctx {
  return useContext(Context) ?? OUTSIDE
}

/** False when the phone asks for less motion or the user turned motion off in the app. */
export function useMotionAllowed(): boolean {
  const reduced = useReducedMotion()
  return !reduced && useDisplay().display.motion
}

export function buzz(display: Display): void {
  if (display.vibrate) navigator.vibrate?.(30)
}
