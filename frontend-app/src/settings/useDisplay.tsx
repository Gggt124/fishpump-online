import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { onboardedAtFrom } from '@/domain/onboarding'
import { useReducedMotion } from '@/ui/useReducedMotion'
import { useTb } from '@/tb/context'
import { DEFAULT_DISPLAY, parseDisplay, type Display } from './display'
import { MotionOverride } from './motionOverride'
import { qk, STALE_TIME } from '@/app/queryKeys'

const CACHE_KEY = 'fp.display'

interface Ctx {
  display: Display
  /** the account copy has loaded, so a change is sent to ThingsBoard */
  ready: boolean
  failed: boolean
  onboardedAt: number | null
  save(patch: Partial<Display>): Promise<'ok' | 'local_only'>
  markOnboarded(ts?: number): Promise<'ok' | 'local_only'>
}

const Context = createContext<Ctx | null>(null)
const OUTSIDE: Ctx = {
  display: DEFAULT_DISPLAY,
  ready: false,
  failed: false,
  onboardedAt: null,
  save: async () => 'local_only',
  markOnboarded: async () => 'local_only',
}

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


type Settings = Record<string, unknown>

const asObject = (v: unknown): Settings => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Settings) : {})

/**
 * The signed-in user's display settings: the phone's copy shows at once, the account copy wins when it arrives.
 * A change is only sent to ThingsBoard once the account copy has loaded, on top of that copy, so a phone that has only
 * defaults can never overwrite what the account holds. Saves are sent one after another.
 */
export function DisplayProvider({ children }: { children: ReactNode }) {
  const tb = useTb()
  const qc = useQueryClient()
  const [display, setDisplay] = useState<Display>(readCache)
  const [onboardedAt, setOnboardedAt] = useState<number | null>(null)
  const latest = useRef(display)
  const pending = useRef(0)
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  const q = useQuery({
    queryKey: qk.userSettings(),
    queryFn: () => tb.userSettings(),
    staleTime: STALE_TIME.static,
    // a failed read is tried again, not given up on
    refetchInterval: (query) => (query.state.status === 'error' ? 15_000 : false),
  })
  const server = useRef<Settings | null>(null)
  server.current = q.data ?? null

  useEffect(() => {
    // no saved settings (a new user, or a phone another user used before): the defaults, not the cached copy
    if (!q.data || pending.current > 0) return
    const d = parseDisplay(asObject(q.data).fishpump)
    latest.current = d
    setDisplay(d)
    setOnboardedAt(onboardedAtFrom(q.data))
    writeCache(d)
  }, [q.data])

  const saveFishpump = useCallback(
    async (patch: Record<string, unknown>) => {
      if (!server.current) return 'local_only' as const
      pending.current++
      const run = queue.current.then(async () => {
        try {
          // a refetch that started before this save would answer with the copy from before it: drop it
          await qc.cancelQueries({ queryKey: qk.userSettings() })
          const base = server.current ?? {}
          const fishpump = { ...asObject(base.fishpump), ...patch }
          await tb.saveUserSettings({ fishpump })
          server.current = { ...base, fishpump }
          qc.setQueryData(qk.userSettings(), server.current)
          return 'ok' as const
        } catch {
          return 'local_only' as const
        } finally {
          pending.current--
        }
      })
      queue.current = run
      return run
    },
    [tb, qc],
  )

  const save = useCallback(
    async (patch: Partial<Display>) => {
      const next = parseDisplay({ ...latest.current, ...patch })
      latest.current = next
      setDisplay(next)
      writeCache(next)
      // the account copy has not loaded: this phone only, and nothing is sent
      return saveFishpump(patch)
    },
    [saveFishpump],
  )

  const markOnboarded = useCallback(
    async (ts = Date.now()) => {
      const res = await saveFishpump({ onboarded_at: ts })
      if (res === 'ok') setOnboardedAt(ts)
      return res
    },
    [saveFishpump],
  )

  const effectiveOnboarded = onboardedAt ?? onboardedAtFrom(q.data)
  return (
    <Context.Provider
      value={{ display, ready: q.data !== undefined, failed: q.isError, onboardedAt: effectiveOnboarded, save, markOnboarded }}
    >
      {children}
    </Context.Provider>
  )
}

/** Outside the provider (login) the defaults apply and nothing is saved. */
export function useDisplay(): Ctx {
  return useContext(Context) ?? OUTSIDE
}

/** False when the phone asks for less motion or the user turned motion off in the app. */
export function useMotionAllowed(): boolean {
  const reduced = useReducedMotion()
  const forced = useContext(MotionOverride)
  const saved = useDisplay().display.motion
  return !reduced && (forced ?? saved)
}

export function buzz(display: Display): void {
  if (display.vibrate) navigator.vibrate?.(30)
}
