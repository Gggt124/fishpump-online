import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { TbProvider } from '@/tb/context'
import { createFakeTb } from '@/test/fakeTb'
import { useWaterDay } from './useWaterDay'

function setup() {
  const tb = createFakeTb()
  const now = Date.now()
  tb.buckets = { d1: { water_ph: [{ ts: now - 3_600_000, value: 7.6 }] } } as typeof tb.buckets
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <TbProvider client={tb}>{children}</TbProvider>
    </QueryClientProvider>
  )
  return { tb, qc, wrapper }
}

test('a failed refetch keeps the data it has; error is only for no data at all', async () => {
  const { tb, qc, wrapper } = setup()
  const { result } = renderHook(() => useWaterDay('d1', 'water_ph'), { wrapper })
  await waitFor(() => expect(result.current.points).toHaveLength(1))
  tb.aggHistory = async () => { throw new Error('boom') }
  await act(() => qc.refetchQueries({ queryKey: ['history', 'd1', 'water_ph', 'water-day'] }))
  expect(result.current.points).toHaveLength(1)
  expect(result.current.error).toBe(false)
})

test('error is set when the first read fails', async () => {
  const { tb, wrapper } = setup()
  tb.aggHistory = async () => { throw new Error('boom') }
  const { result } = renderHook(() => useWaterDay('d1', 'water_ph'), { wrapper })
  await waitFor(() => expect(result.current.error).toBe(true))
})

test('disabled: nothing is requested and loading is false', async () => {
  const { tb, wrapper } = setup()
  const { result } = renderHook(() => useWaterDay('d1', 'water_ph', false), { wrapper })
  expect(result.current.loading).toBe(false)
  expect(tb.aggCalls).toHaveLength(0)
})
