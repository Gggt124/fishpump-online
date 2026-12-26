import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { TbProvider } from '@/tb/context'
import { createFakeTb, makeSnapshot, type FakeTb } from '@/test/fakeTb'
import { resetPondCache, WS_GRACE_MS } from './pondStore'
import { usePond } from './usePond'
import { usePonds } from './usePonds'

function wrapper(tb: FakeTb) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <TbProvider client={tb}>{children}</TbProvider>
    </QueryClientProvider>
  )
}

vi.mock('@/app/session', () => ({ useSession: () => ({ user: { id: 'u2', authority: 'TENANT_ADMIN', customerId: null }, role: 'owner' }) }))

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

test('usePond unsubscribes when the pond changes after WS_GRACE_MS', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const tb = createFakeTb()
    const { rerender } = renderHook(({ id }) => usePond(id), { wrapper: wrapper(tb), initialProps: { id: 'd1' } })
    expect(tb.subscribers('d1')).toBe(1)
    rerender({ id: 'd2' })
    expect(tb.subscribers('d2')).toBe(1)
    expect(tb.subscribers('d1')).toBe(1)
    await act(async () => { vi.advanceTimersByTime(WS_GRACE_MS) })
    expect(tb.subscribers('d1')).toBe(0)
  } finally {
    resetPondCache()
    vi.useRealTimers()
  }
})

test('usePond marks linkLost immediately when socket was down >=10 s during grace period', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const start = Date.now()
    const tb = createFakeTb({
      snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.6, water_temp_c: 26 }, server: { active: true } }, start) },
    })
    const { result, unmount } = renderHook(() => usePond('d1'), { wrapper: wrapper(tb) })
    await waitFor(() => expect(result.current.linkUp).toBe(true))
    unmount()
    act(() => tb.setLink('d1', false))
    await act(async () => { vi.advanceTimersByTime(11_000) })

    const remount = renderHook(() => usePond('d1'), { wrapper: wrapper(tb) })
    await waitFor(() => expect(remount.result.current.view.title).toBe('ค่าเก่า ยังไม่รู้สถานะตอนนี้'))
  } finally {
    resetPondCache()
    vi.useRealTimers()
  }
})

test('usePond reloads alarms when dry_run_state changes', async () => {
  const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { dry_run_state: 'monitor' }, server: { active: true } }, NOW) } })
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

test('usePond says the state is not known once the live link has been down for 10 s, and recovers with the link', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.6, water_temp_c: 26 }, server: { active: true } }, Date.now()) } })
    const { result } = renderHook(() => usePond('d1'), { wrapper: wrapper(tb) })
    await waitFor(() => expect(result.current.linkUp).toBe(true))
    expect(result.current.view.title).toBe('ปลาปลอดภัย')
    act(() => tb.setLink('d1', false))
    await act(async () => { vi.advanceTimersByTime(5000) })
    expect(result.current.view.title).toBe('ปลาปลอดภัย')
    await act(async () => { vi.advanceTimersByTime(6000) })
    expect(result.current.view.title).toBe('ค่าเก่า ยังไม่รู้สถานะตอนนี้')
    act(() => tb.setLink('d1', true))
    expect(result.current.view.title).toBe('ปลาปลอดภัย')
  } finally {
    vi.useRealTimers()
  }
})

test('usePond says the state is not known when the socket never connects within 10 s', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.6, water_temp_c: 26 }, server: { active: true } }, Date.now()) } })
    tb.subscribe = () => () => {} // the socket never connects
    const { result } = renderHook(() => usePond('d1'), { wrapper: wrapper(tb) })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.linkUp).toBe(false)
    await act(async () => { vi.advanceTimersByTime(5000) })
    expect(result.current.view.title).toBe('ปลาปลอดภัย')
    await act(async () => { vi.advanceTimersByTime(6000) })
    expect(result.current.view.title).toBe('ค่าเก่า ยังไม่รู้สถานะตอนนี้')
  } finally {
    vi.useRealTimers()
  }
})

test('usePond: a link that comes up within 10 s of mount cancels the timer', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.6, water_temp_c: 26 }, server: { active: true } }, Date.now()) } })
    const subscribe = tb.subscribe.bind(tb)
    let connect: () => void = () => {}
    tb.subscribe = (id, onS, onL) => {
      const stop = subscribe(id, () => {}, () => {})
      connect = () => onL?.(true)
      void onS
      return stop
    }
    const { result } = renderHook(() => usePond('d1'), { wrapper: wrapper(tb) })
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(async () => { vi.advanceTimersByTime(5000) })
    act(() => connect())
    await act(async () => { vi.advanceTimersByTime(8000) })
    expect(result.current.view.title).toBe('ปลาปลอดภัย')
  } finally {
    vi.useRealTimers()
  }
})

test('usePonds carries the board version and the newest value time for the shop', async () => {
  const tb = createFakeTb({
    ponds: [{ id: 'd1', name: 'fishpump-aa', label: null }],
    snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.6 }, client: { tb_link: { fw_version: '0.4.0' } }, server: { active: true } }, NOW - 5000) },
  })
  const { result } = renderHook(() => usePonds(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.settled).toBe(true))
  expect(result.current.ponds[0].fw).toBe('0.4.0')
  expect(result.current.ponds[0].lastSeen).toBe(NOW - 5000)
  expect(result.current.updatedAt).not.toBeNull()
})

test('usePond returns cached snapshot immediately when remounted for the same pond', async () => {
  const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.4 }, server: { active: true } }, NOW) } })
  const snapSpy = vi.spyOn(tb, 'snapshot')
  const wrap = wrapper(tb)
  const first = renderHook(() => usePond('d1'), { wrapper: wrap })
  await waitFor(() => expect(first.result.current.loading).toBe(false))
  expect(first.result.current.view.ph.value).toBe(7.4)
  first.unmount()

  const second = renderHook(() => usePond('d1'), { wrapper: wrap })
  expect(second.result.current.loading).toBe(false)
  expect(second.result.current.view.ph.value).toBe(7.4)
  expect(snapSpy).toHaveBeenCalledTimes(1)
})

test('usePond with empty deviceId does not open a socket or query alarms', async () => {
  const tb = createFakeTb()
  const subSpy = vi.spyOn(tb, 'subscribe')
  const snapSpy = vi.spyOn(tb, 'snapshot')
  const alarmSpy = vi.spyOn(tb, 'activeAlarms')
  const { result } = renderHook(() => usePond(''), { wrapper: wrapper(tb) })
  expect(result.current.loading).toBe(true)
  expect(subSpy).not.toHaveBeenCalled()
  expect(snapSpy).not.toHaveBeenCalled()
  expect(alarmSpy).not.toHaveBeenCalled()
})

test('two simultaneous usePond calls for the same pond share one WebSocket', () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.2 }, server: { active: true } }, NOW) } })
    const wrap = wrapper(tb)
    const a = renderHook(() => usePond('d1'), { wrapper: wrap })
    const b = renderHook(() => usePond('d1'), { wrapper: wrap })
    expect(tb.subscribers('d1')).toBe(1)
    a.unmount()
    expect(tb.subscribers('d1')).toBe(1)
    b.unmount()
    expect(tb.subscribers('d1')).toBe(1)
    act(() => { vi.advanceTimersByTime(WS_GRACE_MS) })
    expect(tb.subscribers('d1')).toBe(0)
  } finally {
    resetPondCache()
    vi.useRealTimers()
  }
})
