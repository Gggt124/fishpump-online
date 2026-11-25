import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { TbProvider } from '@/tb/context'
import { createFakeTb, makeSnapshot, type FakeTb } from '@/test/fakeTb'
import { usePond } from './usePond'

function wrapper(tb: FakeTb) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <TbProvider client={tb}>{children}</TbProvider>
    </QueryClientProvider>
  )
}

const NOW = Date.now()

test('usePond derives the view from pushed values', async () => {
  const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.6 }, server: { active: true } }, NOW) } })
  const { result } = renderHook(() => usePond('d1'), { wrapper: wrapper(tb) })
  expect(result.current.loading).toBe(true)
  await waitFor(() => expect(result.current.loading).toBe(false))
  expect(result.current.view.ph.value).toBe(7.6)
  act(() => tb.push('d1', makeSnapshot({ telemetry: { water_ph: 7.9 } }, NOW + 1000)))
  expect(result.current.view.ph.value).toBe(7.9)
})

test('usePond unsubscribes when the pond changes', async () => {
  const tb = createFakeTb()
  const { rerender } = renderHook(({ id }) => usePond(id), { wrapper: wrapper(tb), initialProps: { id: 'd1' } })
  expect(tb.subscribers('d1')).toBe(1)
  rerender({ id: 'd2' })
  expect(tb.subscribers('d1')).toBe(0)
  expect(tb.subscribers('d2')).toBe(1)
})

test('usePond reloads alarms when dry_run_state changes', async () => {
  const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { dry_run_state: 'monitoring' }, server: { active: true } }, NOW) } })
  const spy = vi.spyOn(tb, 'activeAlarms')
  renderHook(() => usePond('d1'), { wrapper: wrapper(tb) })
  await waitFor(() => expect(spy).toHaveBeenCalledTimes(1))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { dry_run_state: 'locked' } }, NOW + 1000)))
  await waitFor(() => expect(spy).toHaveBeenCalledTimes(2))
})

test('usePond reports the socket link', async () => {
  const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7 } }, NOW) } })
  const { result } = renderHook(() => usePond('d1'), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.linkUp).toBe(true))
  act(() => tb.setLink('d1', false))
  expect(result.current.linkUp).toBe(false)
})
