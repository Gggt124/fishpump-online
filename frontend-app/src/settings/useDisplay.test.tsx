import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { TbProvider } from '@/tb/context'
import { createFakeTb, CUSTOMER, type FakeTb } from '@/test/fakeTb'
import { renderApp } from '@/test/renderApp'
import { setReducedMotion } from '@/test/setup'
import { DEFAULT_DISPLAY } from './display'
import { buzz, DisplayProvider, useDisplay, useMotionAllowed } from './useDisplay'

const original = window.matchMedia

function setMatchMedia(f: typeof window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: f })
}

/** A phone whose dark-mode setting the test can flip. */
function fakePhone(dark: boolean) {
  const listeners = new Set<() => void>()
  let isDark = dark
  setMatchMedia(((query: string) => ({
    matches: query.includes('prefers-color-scheme') ? isDark : false,
    media: query,
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  })) as unknown as typeof window.matchMedia)
  return (v: boolean) => {
    isDark = v
    listeners.forEach((cb) => cb())
  }
}

afterEach(() => {
  setMatchMedia(original)
  document.documentElement.style.fontSize = ''
})

const shown = () => document.querySelector('.ph, .f') as HTMLElement
const cached = () => JSON.parse(localStorage.getItem('fp.display') ?? 'null')
const signedIn = (settings: Record<string, unknown> = {}) => {
  const tb = createFakeTb({ user: CUSTOMER })
  tb.settings = settings
  return tb
}

function wrapper(tb: FakeTb) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <TbProvider client={tb}>
        <DisplayProvider>{children}</DisplayProvider>
      </TbProvider>
    </QueryClientProvider>
  )
}

test('the cached display applies before ThingsBoard answers, then ThingsBoard wins', async () => {
  localStorage.setItem('fp.display', JSON.stringify({ ...DEFAULT_DISPLAY, theme: 'dark' }))
  const tb = signedIn()
  const answers: Array<(s: Record<string, unknown>) => void> = []
  tb.userSettings = () => new Promise((r) => answers.push(r))
  renderApp(tb, '/settings')
  await waitFor(() => expect(shown()).toHaveAttribute('data-theme', 'dark'))
  await waitFor(() => expect(answers.length).toBeGreaterThan(0))
  act(() => answers.forEach((a) => a({ fishpump: { ...DEFAULT_DISPLAY, theme: 'light', textSize: 'large' } })))
  await waitFor(() => expect(shown()).toHaveAttribute('data-theme', 'light'))
  await waitFor(() => expect(document.documentElement.style.fontSize).toBe('115%'))
  expect(cached()).toMatchObject({ theme: 'light', textSize: 'large' })
})

test("another user's cached display is not kept when this user has none saved", async () => {
  localStorage.setItem('fp.display', JSON.stringify({ ...DEFAULT_DISPLAY, theme: 'dark', textSize: 'xlarge' }))
  const tb = signedIn({})
  renderApp(tb, '/settings')
  await waitFor(() => expect(shown()).toHaveAttribute('data-theme', 'light'))
  await waitFor(() => expect(document.documentElement.style.fontSize).toBe('100%'))
  expect(cached()).toEqual(DEFAULT_DISPLAY)
})

test('signing out clears the cached display', async () => {
  const tb = signedIn({ fishpump: { ...DEFAULT_DISPLAY, theme: 'dark' } })
  renderApp(tb, '/settings')
  await waitFor(() => expect(shown()).toHaveAttribute('data-theme', 'dark'))
  expect(cached()).not.toBeNull()
  act(() => tb.loseSession())
  await waitFor(() => expect(localStorage.getItem('fp.display')).toBeNull())
})

test('two saves in the same tick both stick', async () => {
  const tb = signedIn()
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.ready).toBe(true))
  await act(async () => {
    void result.current.save({ theme: 'dark' })
    void result.current.save({ textSize: 'large' })
  })
  expect(result.current.display).toMatchObject({ theme: 'dark', textSize: 'large' })
  expect(tb.savedSettings.at(-1)).toEqual({ fishpump: { theme: 'dark', textSize: 'large' } })
  expect(cached()).toMatchObject({ theme: 'dark', textSize: 'large' })
})

test('a theme given to App beats the saved one', async () => {
  renderApp(signedIn({ fishpump: { ...DEFAULT_DISPLAY, theme: 'dark' } }), '/settings', { theme: 'light' })
  await waitFor(() => expect(shown()).toBeInTheDocument())
  expect(shown()).toHaveAttribute('data-theme', 'light')
})

test('system theme follows the phone and changes with it', async () => {
  const setDark = fakePhone(true)
  renderApp(signedIn({ fishpump: { ...DEFAULT_DISPLAY, theme: 'system' } }), '/settings')
  await waitFor(() => expect(shown()).toHaveAttribute('data-theme', 'dark'))
  act(() => setDark(false))
  expect(shown()).toHaveAttribute('data-theme', 'light')
})

test('text size sets the root font size only inside the app and clears on sign out', async () => {
  const tb = signedIn({ fishpump: { ...DEFAULT_DISPLAY, textSize: 'xlarge' } })
  renderApp(tb, '/settings')
  await waitFor(() => expect(document.documentElement.style.fontSize).toBe('130%'))
  act(() => tb.loseSession())
  await waitFor(() => expect(document.documentElement.style.fontSize).toBe(''))
})

test('motion off stops animations like reduced motion does', async () => {
  const tb = signedIn({ fishpump: { ...DEFAULT_DISPLAY, motion: false } })
  renderApp(tb, '/settings')
  await waitFor(() => expect(shown()).toHaveAttribute('data-motion', 'off'))
  const { result } = renderHook(() => useMotionAllowed(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current).toBe(false))
})

test('motion is allowed by default and the phone setting turns it off too', () => {
  const tb = signedIn()
  expect(renderHook(() => useMotionAllowed(), { wrapper: wrapper(tb) }).result.current).toBe(true)
  setReducedMotion(true)
  expect(renderHook(() => useMotionAllowed(), { wrapper: wrapper(tb) }).result.current).toBe(false)
})

test('a saved change shows at once, goes to the cache and to ThingsBoard', async () => {
  const tb = signedIn()
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.ready).toBe(true))
  let r: string | undefined
  await act(async () => {
    r = await result.current.save({ theme: 'dark', unitPrice: 4.5 })
  })
  expect(r).toBe('ok')
  expect(result.current.display).toMatchObject({ theme: 'dark', unitPrice: 4.5 })
  expect(tb.savedSettings).toEqual([{ fishpump: { theme: 'dark', unitPrice: 4.5 } }])
  expect(cached().theme).toBe('dark')
})

test('a failed save keeps the change on this phone and says so', async () => {
  const tb = signedIn()
  tb.saveUserSettings = async () => {
    throw new Error('offline')
  }
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.ready).toBe(true))
  let r: string | undefined
  await act(async () => {
    r = await result.current.save({ vibrate: false })
  })
  expect(r).toBe('local_only')
  expect(result.current.display.vibrate).toBe(false)
  expect(cached().vibrate).toBe(false)
})

test('login page keeps its look whatever the display settings are', async () => {
  localStorage.setItem('fp.display', JSON.stringify({ ...DEFAULT_DISPLAY, theme: 'dark', textSize: 'xlarge', motion: false }))
  renderApp(createFakeTb({ user: null }), '/login')
  await screen.findByRole('heading', { name: 'Magic drum Filter' })
  expect(document.querySelector('.ph')).toBeNull()
  expect(document.documentElement.style.fontSize).toBe('')
})

test('buzz vibrates 30 ms only when vibration is on', () => {
  const vibrate = vi.fn()
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate })
  buzz({ ...DEFAULT_DISPLAY, vibrate: false })
  expect(vibrate).not.toHaveBeenCalled()
  buzz(DEFAULT_DISPLAY)
  expect(vibrate).toHaveBeenCalledWith(30)
  Reflect.deleteProperty(navigator, 'vibrate')
})

function deferred<T>() {
  let resolve: (v: T) => void = () => {}
  let reject: (e: unknown) => void = () => {}
  const promise = new Promise<T>((a, b) => {
    resolve = a
    reject = b
  })
  return { promise, resolve, reject }
}

test('when the account copy cannot be read, a save stays on this phone and sends nothing', async () => {
  const tb = signedIn()
  let asked = 0
  tb.userSettings = async () => {
    asked++
    throw new Error('offline')
  }
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(asked).toBeGreaterThan(0))
  let r: string | undefined
  await act(async () => {
    r = await result.current.save({ theme: 'dark' })
  })
  expect(r).toBe('local_only')
  expect(tb.savedSettings).toEqual([])
  expect(result.current.display.theme).toBe('dark')
})

test('a save before the account copy arrives is local; after it arrives the PUT carries the account copy, not defaults', async () => {
  const tb = signedIn()
  const late = deferred<Record<string, unknown>>()
  tb.userSettings = () => late.promise
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  let first: string | undefined
  await act(async () => {
    first = await result.current.save({ vibrate: false })
  })
  expect(first).toBe('local_only')
  expect(tb.savedSettings).toEqual([])
  await act(async () => late.resolve({ fishpump: { theme: 'dark', unitPrice: 7, extra: 'kept' }, other: 1 }))
  await waitFor(() => expect(result.current.display).toMatchObject({ theme: 'dark', unitPrice: 7 }))
  await act(async () => {
    await result.current.save({ textSize: 'large' })
  })
  expect(tb.savedSettings).toEqual([{ fishpump: { theme: 'dark', unitPrice: 7, extra: 'kept', textSize: 'large' } }])
})

test('two quick saves reach ThingsBoard in order, so the second value is the one that stays', async () => {
  const tb = signedIn({ fishpump: { unitPrice: 6 } })
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.ready).toBe(true))
  const gate = deferred<void>()
  const put = tb.saveUserSettings
  let n = 0
  tb.saveUserSettings = async (p) => {
    if (++n === 1) await gate.promise
    return put(p)
  }
  let a: Promise<string> | undefined
  let b: Promise<string> | undefined
  await act(async () => {
    a = result.current.save({ theme: 'dark' })
    b = result.current.save({ theme: 'light' })
  })
  expect(n).toBe(1)
  await act(async () => {
    gate.resolve()
    await Promise.all([a, b])
  })
  expect(tb.savedSettings).toEqual([{ fishpump: { unitPrice: 6, theme: 'dark' } }, { fishpump: { unitPrice: 6, theme: 'light' } }])
  expect(tb.settings).toEqual({ fishpump: { unitPrice: 6, theme: 'light' } })
  expect(result.current.display.theme).toBe('light')
})

test('a refetch of the account copy that started before a save cannot put the old copy back', async () => {
  const tb = signedIn({ fishpump: { unitPrice: 6 } })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { result } = renderHook(() => useDisplay(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>
        <TbProvider client={tb}>
          <DisplayProvider>{children}</DisplayProvider>
        </TbProvider>
      </QueryClientProvider>
    ),
  })
  await waitFor(() => expect(result.current.ready).toBe(true))
  // the phone comes back to the app: a refetch starts and answers late with the copy from before the save
  const old = deferred<Record<string, unknown>>()
  tb.userSettings = () => old.promise
  void qc.refetchQueries({ queryKey: ['user-settings'] })
  await act(async () => {
    await result.current.save({ theme: 'dark' })
  })
  await act(async () => old.resolve({ fishpump: { unitPrice: 6 } }))
  expect(result.current.display.theme).toBe('dark')
  await act(async () => {
    await result.current.save({ textSize: 'large' })
  })
  expect(tb.savedSettings.at(-1)).toEqual({ fishpump: { unitPrice: 6, theme: 'dark', textSize: 'large' } })
})

test('markOnboarded saves fishpump.onboarded_at while keeping display choices intact', async () => {
  const tb = signedIn({ fishpump: { theme: 'dark', unitPrice: 6 } })
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.ready).toBe(true))
  expect(result.current.onboardedAt).toBeNull()
  let r: string | undefined
  await act(async () => {
    r = await result.current.markOnboarded(1_700_000_000_000)
  })
  expect(r).toBe('ok')
  expect(result.current.onboardedAt).toBe(1_700_000_000_000)
  expect(tb.settings).toEqual({ fishpump: { theme: 'dark', unitPrice: 6, onboarded_at: 1_700_000_000_000 } })
})

test('a queued save does not fire after logout', async () => {
  const tb = signedIn({ fishpump: { unitPrice: 6 } })
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.ready).toBe(true))
  const gate = deferred<void>()
  const put = tb.saveUserSettings
  let calls = 0
  tb.saveUserSettings = async (p) => {
    calls++
    if (calls === 1) await gate.promise
    return put(p)
  }
  let a: Promise<string> | undefined
  let b: Promise<string> | undefined
  await act(async () => {
    a = result.current.save({ theme: 'dark' })
    b = result.current.save({ theme: 'light' })
  })
  expect(calls).toBe(1)
  act(() => tb.loseSession())
  await act(async () => {
    gate.resolve()
    await Promise.all([a, b])
  })
  expect(calls).toBe(1)
})

test('while impersonating, DisplayProvider isolates cache in sessionStorage and leaves localStorage untouched', async () => {
  localStorage.setItem('fp.display', JSON.stringify({ ...DEFAULT_DISPLAY, theme: 'light', textSize: 'normal' }))
  const tb = signedIn({ fishpump: { ...DEFAULT_DISPLAY, theme: 'dark', textSize: 'large' } })
  tb.impersonationMeta = {
    userId: 'u1',
    customerId: 'c1',
    label: 'คุณสมชาย',
    email: 'somchai@gmail.com',
    returnTo: '/shop/customers/c1',
  }
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.ready).toBe(true))
  await waitFor(() => expect(result.current.display).toMatchObject({ theme: 'dark', textSize: 'large' }))
  expect(JSON.parse(localStorage.getItem('fp.display') ?? 'null')).toMatchObject({ theme: 'light', textSize: 'normal' })
  expect(JSON.parse(sessionStorage.getItem('fp.imp.display') ?? 'null')).toMatchObject({ theme: 'dark', textSize: 'large' })

  await act(async () => {
    expect(await result.current.save({ textSize: 'xlarge' })).toBe('ok')
  })
  expect(JSON.parse(localStorage.getItem('fp.display') ?? 'null')).toMatchObject({ theme: 'light', textSize: 'normal' })
  expect(JSON.parse(sessionStorage.getItem('fp.imp.display') ?? 'null')).toMatchObject({ theme: 'dark', textSize: 'xlarge' })
  expect(tb.savedSettings.at(-1)).toEqual({ fishpump: { ...DEFAULT_DISPLAY, theme: 'dark', textSize: 'xlarge' } })
})

test('navStyle defaults to floating, parses valid values, falls back on invalid values, and saves to account', async () => {
  const { parseDisplay } = await import('./display')
  expect(DEFAULT_DISPLAY.navStyle).toBe('floating')
  expect(parseDisplay({ navStyle: 'top' }).navStyle).toBe('top')
  expect(parseDisplay({ navStyle: 'drawer' }).navStyle).toBe('drawer')
  expect(parseDisplay({ navStyle: 'bottom' }).navStyle).toBe('floating')
  expect(parseDisplay({}).navStyle).toBe('floating')

  const tb = signedIn({ fishpump: { theme: 'dark' } })
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.ready).toBe(true))
  expect(result.current.display.navStyle).toBe('floating')

  let status: string | undefined
  await act(async () => {
    status = await result.current.save({ navStyle: 'top' })
  })
  expect(status).toBe('ok')
  expect(result.current.display.navStyle).toBe('top')
  expect(cached().navStyle).toBe('top')
  expect(tb.savedSettings.at(-1)?.fishpump).toMatchObject({ theme: 'dark', navStyle: 'top' })
})
