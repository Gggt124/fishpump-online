import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { TbProvider } from '@/tb/context'
import { createFakeTb, OWNER, type FakeTb } from '@/test/fakeTb'
import { SessionProvider, useSession } from './session'

function makeWrapper(tb: FakeTb, initialEntry = '/shop/customers/c1') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  qc.setQueryData(['stale-key'], 'old')
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <TbProvider client={tb}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <SessionProvider>{children}</SessionProvider>
        </MemoryRouter>
      </TbProvider>
    </QueryClientProvider>
  )
  return { Wrapper, qc }
}

const META = {
  customerId: 'c1',
  label: 'คุณสมชาย',
  email: 'somchai@gmail.com',
  returnTo: '/shop/customers/c1',
}

describe('SessionProvider impersonation', () => {
  test('startImpersonation switches to customer, clears query cache, and preserves localStorage caches', async () => {
    localStorage.setItem('fp.display', '{"theme":"dark"}')
    localStorage.setItem('fp.pond', 'owner-pond')
    const tb = createFakeTb({ user: OWNER })
    const { Wrapper, qc } = makeWrapper(tb)
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.status).toBe('signedIn'))
    expect(result.current.role).toBe('owner')

    let res!: Awaited<ReturnType<typeof result.current.startImpersonation>>
    await act(async () => {
      res = await result.current.startImpersonation('u1', META)
    })
    expect(res.ok).toBe(true)
    expect(result.current.role).toBe('customer')
    expect(result.current.impersonation).toEqual({ ...META, userId: 'u1' })
    expect(qc.getQueryData(['stale-key'])).toBeUndefined()
    expect(localStorage.getItem('fp.display')).toBe('{"theme":"dark"}')
    expect(localStorage.getItem('fp.pond')).toBe('owner-pond')
  })

  test('startImpersonation returns { ok: false, error } and keeps owner signed in on error', async () => {
    const tb = createFakeTb({ user: OWNER })
    tb.impersonateError = new Error('boom')
    const { Wrapper } = makeWrapper(tb)
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.status).toBe('signedIn'))
    let res!: Awaited<ReturnType<typeof result.current.startImpersonation>>
    await act(async () => {
      res = await result.current.startImpersonation('u1', META)
    })
    expect(res.ok).toBe(false)
    expect(result.current.role).toBe('owner')
    expect(result.current.impersonation).toBeNull()
  })

  test('stopImpersonation restores owner session and preserves localStorage display cache', async () => {
    localStorage.setItem('fp.display', '{"theme":"dark"}')
    const tb = createFakeTb({ user: OWNER })
    const { Wrapper } = makeWrapper(tb)
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.status).toBe('signedIn'))
    await act(async () => {
      await result.current.startImpersonation('u1', META)
    })
    let exited!: Awaited<ReturnType<typeof result.current.stopImpersonation>>
    await act(async () => {
      exited = await result.current.stopImpersonation()
    })
    expect(exited).toEqual({ ok: true, returnTo: '/shop/customers/c1' })
    expect(result.current.role).toBe('owner')
    expect(result.current.impersonation).toBeNull()
    expect(localStorage.getItem('fp.display')).toBe('{"theme":"dark"}')
  })

  test('stopImpersonation signs out with owner-expired loginNotice when ownerAfterExit is null', async () => {
    const tb = createFakeTb({ user: OWNER })
    tb.ownerAfterExit = null
    const { Wrapper } = makeWrapper(tb)
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.status).toBe('signedIn'))
    await act(async () => {
      await result.current.startImpersonation('u1', META)
    })
    let exited!: Awaited<ReturnType<typeof result.current.stopImpersonation>>
    await act(async () => {
      exited = await result.current.stopImpersonation()
    })
    expect(exited.ok).toBe(false)
    expect(result.current.status).toBe('signedOut')
    expect(result.current.loginNotice).toBe('เซสชันเจ้าของหมดอายุ กรุณาเข้าสู่ระบบใหม่')
  })

  test('auth_lost while impersonating restores owner with toast notice and navigates back', async () => {
    const tb = createFakeTb({ user: OWNER })
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    let latestSession!: ReturnType<typeof useSession>
    function Probe() {
      latestSession = useSession()
      const loc = useLocation()
      return <div data-testid="loc">{loc.pathname}</div>
    }
    render(
      <QueryClientProvider client={qc}>
        <TbProvider client={tb}>
          <MemoryRouter initialEntries={['/pond/d1']}>
            <SessionProvider>
              <Routes>
                <Route path="*" element={<Probe />} />
              </Routes>
            </SessionProvider>
          </MemoryRouter>
        </TbProvider>
      </QueryClientProvider>,
    )

    await waitFor(() => expect(latestSession.status).toBe('signedIn'))
    await act(async () => {
      await latestSession.startImpersonation('u1', META)
    })
    expect(latestSession.role).toBe('customer')

    act(() => tb.loseSession('auth_lost'))
    await waitFor(() => expect(latestSession.role).toBe('owner'))
    expect(latestSession.status).toBe('signedIn')
    expect(latestSession.impersonation).toBeNull()
    expect(latestSession.impersonationNotice).toBe('เซสชันลูกค้าหมดอายุ กลับหน้าร้านแล้ว')
    expect(screen.getByTestId('loc')).toHaveTextContent('/shop/customers/c1')
  })

  test('signOut while impersonating delegates to stopImpersonation and never calls tb.logout()', async () => {
    const tb = createFakeTb({ user: OWNER })
    const logoutSpy = vi.spyOn(tb, 'logout')
    const { Wrapper } = makeWrapper(tb)
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.status).toBe('signedIn'))
    await act(async () => {
      await result.current.startImpersonation('u1', META)
    })
    await act(async () => {
      result.current.signOut()
    })
    await waitFor(() => expect(result.current.role).toBe('owner'))
    expect(logoutSpy).not.toHaveBeenCalled()
    expect(tb.exitCalls).toBe(1)
  })
})
