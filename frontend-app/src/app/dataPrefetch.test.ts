import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { qk } from '@/app/queryKeys'
import { saveKind, saveRange } from '@/screens/graph/graphHelpers'
import { createFakeTb } from '@/test/fakeTb'
import { PREFETCH_CLEARED_MAX_PONDS, prefetchAlertsData, prefetchDataForPath, prefetchGraphData } from './dataPrefetch'

afterEach(() => {
  sessionStorage.clear()
})

function withSaveData(value: boolean, fn: () => void) {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  const prev = nav.connection
  Object.defineProperty(nav, 'connection', { configurable: true, value: { saveData: value } })
  try {
    fn()
  } finally {
    Object.defineProperty(nav, 'connection', { configurable: true, value: prev })
  }
}

describe('dataPrefetch', () => {
  it('skips all prefetch calls when saveData is true', () => {
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'prefetchQuery')
    const tb = createFakeTb()
    withSaveData(true, () => {
      prefetchAlertsData(qc, tb, ['p1', 'p2'])
      prefetchGraphData(qc, tb, 'p1')
      prefetchDataForPath('/alerts', { qc, tb, pondIds: ['p1'], activePondId: 'p1' })
      prefetchDataForPath('/graph', { qc, tb, pondIds: ['p1'], activePondId: 'p1' })
    })
    expect(spy).not.toHaveBeenCalled()
  })

  it('caps alarmsCleared prefetch at PREFETCH_CLEARED_MAX_PONDS (3)', () => {
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'prefetchQuery').mockResolvedValue(undefined)
    const tb = createFakeTb()
    prefetchAlertsData(qc, tb, ['p1', 'p2', 'p3', 'p4', 'p5'])
    expect(spy).toHaveBeenCalledTimes(PREFETCH_CLEARED_MAX_PONDS)
    expect(spy.mock.calls.map((c) => c[0].queryKey)).toEqual([
      qk.alarmsCleared('p1'),
      qk.alarmsCleared('p2'),
      qk.alarmsCleared('p3'),
    ])
  })

  it('prefetches exact saved (kind, range) pair and matching runs query', () => {
    saveKind('ph')
    saveRange('7d')
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'prefetchQuery').mockResolvedValue(undefined)
    const tb = createFakeTb()
    prefetchGraphData(qc, tb, 'p1')
    expect(spy.mock.calls.map((c) => c[0].queryKey)).toEqual([
      qk.graphSeries('p1', '7d', 'ph', 'water_ph'),
      qk.graphRuns('p1', '7d'),
    ])
  })

  it('prefetches power energy + power lines + runs24 when savedKind is power and range is 24h', () => {
    saveKind('power')
    saveRange('24h')
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'prefetchQuery').mockResolvedValue(undefined)
    const tb = createFakeTb()
    prefetchGraphData(qc, tb, 'p1')
    expect(spy.mock.calls.map((c) => c[0].queryKey)).toEqual([
      qk.graph('p1', '24h', 'power'),
      qk.graphSeries('p1', '24h', 'power', 'power_w'),
      qk.graphRuns('p1', '24h'),
    ])
  })

  it('silently swallows rejected prefetch queries', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const tb = createFakeTb()
    tb.clearedAlarms = async () => { throw new Error('boom') }
    expect(() => prefetchAlertsData(qc, tb, ['p1'])).not.toThrow()
    await Promise.resolve()
  })
})
