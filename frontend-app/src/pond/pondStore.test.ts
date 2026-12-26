import { vi } from 'vitest'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import {
  getPondSnapshotState,
  refreshPondSnapshot,
  resetPondCache,
  seedPondSnapshot,
  SNAPSHOT_STALE_MS,
  subscribePond,
  WS_GRACE_MAX,
  WS_GRACE_MS,
} from './pondStore'

const NOW = 1_700_000_000_000

test('multiple subscribers share one WebSocket and close it after WS_GRACE_MS', () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    const tb = createFakeTb({
      snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.4 }, server: { active: true } }, NOW) },
    })
    const subSpy = vi.spyOn(tb, 'subscribe')
    const stop1 = subscribePond(tb, 'd1', () => {})
    const stop2 = subscribePond(tb, 'd1', () => {})
    expect(subSpy).toHaveBeenCalledTimes(1)
    expect(tb.subscribers('d1')).toBe(1)

    stop1()
    expect(tb.subscribers('d1')).toBe(1)

    stop2()
    expect(tb.subscribers('d1')).toBe(1)

    vi.advanceTimersByTime(WS_GRACE_MS - 1)
    expect(tb.subscribers('d1')).toBe(1)

    vi.advanceTimersByTime(1)
    expect(tb.subscribers('d1')).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

test('resubscribing before WS_GRACE_MS cancels timer and keeps linkUp', () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    const tb = createFakeTb({
      snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.4 }, server: { active: true } }, NOW) },
    })
    const subSpy = vi.spyOn(tb, 'subscribe')
    const stop1 = subscribePond(tb, 'd1', () => {})
    tb.setLink('d1', true)
    expect(getPondSnapshotState(tb, 'd1').linkUp).toBe(true)

    stop1()
    vi.advanceTimersByTime(WS_GRACE_MS - 5000)
    const stop2 = subscribePond(tb, 'd1', () => {})
    vi.advanceTimersByTime(WS_GRACE_MS)

    expect(subSpy).toHaveBeenCalledTimes(1)
    expect(tb.subscribers('d1')).toBe(1)
    expect(getPondSnapshotState(tb, 'd1').linkUp).toBe(true)
    stop2()
  } finally {
    vi.useRealTimers()
  }
})

test('grace pool enforces WS_GRACE_MAX LRU eviction', () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    expect(WS_GRACE_MAX).toBe(2)
    const tb = createFakeTb()
    const stop1 = subscribePond(tb, 'd1', () => {})
    stop1()
    vi.setSystemTime(NOW + 100)
    const stop2 = subscribePond(tb, 'd2', () => {})
    stop2()
    vi.setSystemTime(NOW + 200)
    const stop3 = subscribePond(tb, 'd3', () => {})
    stop3()

    expect(tb.subscribers('d1')).toBe(0)
    expect(tb.subscribers('d2')).toBe(1)
    expect(tb.subscribers('d3')).toBe(1)
  } finally {
    vi.useRealTimers()
  }
})

test('linkDownAt tracks when socket dropped while unsubscribed in grace', () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    const tb = createFakeTb()
    const stop = subscribePond(tb, 'd1', () => {})
    tb.setLink('d1', true)
    expect(getPondSnapshotState(tb, 'd1').linkDownAt).toBeNull()

    stop()
    vi.setSystemTime(NOW + 5_000)
    tb.setLink('d1', false)
    expect(getPondSnapshotState(tb, 'd1').linkDownAt).toBe(NOW + 5_000)
  } finally {
    vi.useRealTimers()
  }
})

test('resetPondCache cancels pending grace timer and closes socket immediately', () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    const tb = createFakeTb()
    const stop = subscribePond(tb, 'd1', () => {})
    stop()
    expect(tb.subscribers('d1')).toBe(1)

    resetPondCache()
    expect(tb.subscribers('d1')).toBe(0)
    expect(getPondSnapshotState(tb, 'd1').snapshot).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

test('cached snapshot remains available after unsubscribe and skips fresh REST refetch', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    const tb = createFakeTb({
      snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.5 }, server: { active: true } }, NOW) },
    })
    const snapSpy = vi.spyOn(tb, 'snapshot')
    const stop1 = subscribePond(tb, 'd1', () => {})
    await vi.runAllTimersAsync()
    expect(snapSpy).toHaveBeenCalledTimes(1)
    expect(getPondSnapshotState(tb, 'd1').snapshot?.telemetry.water_ph?.value).toBe(7.5)

    stop1()
    expect(getPondSnapshotState(tb, 'd1').snapshot?.telemetry.water_ph?.value).toBe(7.5)
    vi.advanceTimersByTime(WS_GRACE_MS)
    expect(getPondSnapshotState(tb, 'd1').linkUp).toBe(false)

    // Within SNAPSHOT_STALE_MS: no REST refetch
    const stop2 = subscribePond(tb, 'd1', () => {})
    await Promise.resolve()
    expect(snapSpy).toHaveBeenCalledTimes(1)
    stop2()

    // Past SNAPSHOT_STALE_MS from stop2's live WS snapshot: triggers background REST refetch
    vi.setSystemTime(NOW + WS_GRACE_MS + SNAPSHOT_STALE_MS + 1)
    const stop3 = subscribePond(tb, 'd1', () => {})
    await Promise.resolve()
    expect(snapSpy).toHaveBeenCalledTimes(2)
    stop3()
  } finally {
    vi.useRealTimers()
  }
})

test('refreshPondSnapshot deduplicates concurrent calls and honours force', async () => {
  let resolveSnap!: (s: ReturnType<typeof makeSnapshot>) => void
  const tb = createFakeTb()
  const snapSpy = vi.spyOn(tb, 'snapshot').mockImplementation(
    () => new Promise((r) => { resolveSnap = r }),
  )

  const p1 = refreshPondSnapshot(tb, 'd1')
  const p2 = refreshPondSnapshot(tb, 'd1')
  expect(snapSpy).toHaveBeenCalledTimes(1)

  resolveSnap(makeSnapshot({ telemetry: { water_ph: 7.2 } }, NOW))
  await Promise.all([p1, p2])
  expect(getPondSnapshotState(tb, 'd1').snapshot?.telemetry.water_ph?.value).toBe(7.2)

  // Non-forced refresh is skipped when fresh
  await refreshPondSnapshot(tb, 'd1')
  expect(snapSpy).toHaveBeenCalledTimes(1)

  // Forced refresh runs even when fresh
  const p3 = refreshPondSnapshot(tb, 'd1', { force: true })
  expect(snapSpy).toHaveBeenCalledTimes(2)
  resolveSnap(makeSnapshot({ telemetry: { water_ph: 7.3 } }, NOW + 1000))
  await p3
  expect(getPondSnapshotState(tb, 'd1').snapshot?.telemetry.water_ph?.value).toBe(7.3)
})

test('seedPondSnapshot preserves newer WS timestamps and keeps REST-only server attrs', () => {
  const tb = createFakeTb({
    snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.0 }, server: { active: true } }, NOW) },
  })
  const stop = subscribePond(tb, 'd1', () => {})
  tb.push('d1', makeSnapshot({ telemetry: { water_ph: 7.8 } }, NOW + 5000))

  // Older telemetry must not regress water_ph, while REST-only server.tech and server.rule_meta are added
  seedPondSnapshot(
    tb,
    'd1',
    makeSnapshot({ telemetry: { water_ph: 7.1 }, server: { tech: { name: 'เอก', phone: '081' }, rule_meta: {} } }, NOW + 1000),
    NOW + 1000,
  )
  const snap = getPondSnapshotState(tb, 'd1').snapshot
  expect(snap?.telemetry.water_ph?.value).toBe(7.8)
  expect(snap?.server.tech?.value).toEqual({ name: 'เอก', phone: '081' })
  expect(snap?.server.rule_meta).toBeDefined()
  stop()
})

test('empty deviceId never opens a WebSocket or calls tb.snapshot', async () => {
  const tb = createFakeTb()
  const subSpy = vi.spyOn(tb, 'subscribe')
  const snapSpy = vi.spyOn(tb, 'snapshot')
  const stop = subscribePond(tb, '', () => {})
  await refreshPondSnapshot(tb, '', { force: true })
  seedPondSnapshot(tb, '', makeSnapshot({ telemetry: { water_ph: 7 } }, NOW))
  expect(subSpy).not.toHaveBeenCalled()
  expect(snapSpy).not.toHaveBeenCalled()
  expect(getPondSnapshotState(tb, '').snapshot).toBeNull()
  stop()
})

test('resetPondCache closes active sockets and clears entries', () => {
  const tb = createFakeTb({
    snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.6 } }, NOW) },
  })
  subscribePond(tb, 'd1', () => {})
  expect(tb.subscribers('d1')).toBe(1)
  seedPondSnapshot(tb, 'd1', makeSnapshot({ telemetry: { water_ph: 7.6 } }, NOW), NOW)
  expect(getPondSnapshotState(tb, 'd1').snapshot).not.toBeNull()

  resetPondCache()
  expect(tb.subscribers('d1')).toBe(0)
  expect(getPondSnapshotState(tb, 'd1').snapshot).toBeNull()
})

test('distinct TbClient instances do not share cached snapshots', () => {
  const tb1 = createFakeTb()
  const tb2 = createFakeTb()
  seedPondSnapshot(tb1, 'd1', makeSnapshot({ telemetry: { water_ph: 7.1 } }, NOW), NOW)
  expect(getPondSnapshotState(tb1, 'd1').snapshot?.telemetry.water_ph?.value).toBe(7.1)
  expect(getPondSnapshotState(tb2, 'd1').snapshot).toBeNull()
})
