import { createElement, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { DAY, HOUR, rangeWindow } from '@/domain/history'
import { TbProvider } from '@/tb/context'
import { createFakeTb } from '@/test/fakeTb'
import { useGraphData } from './useGraphData'

const dec = (day: number, hour = 0, min = 0) => new Date(2026, 11, day, hour, min).getTime()
const NOW = dec(14, 15, 0)

function setup() {
  const tb = createFakeTb()
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      QueryClientProvider,
      { client: qc },
      createElement(TbProvider, { client: tb } as unknown as Parameters<typeof TbProvider>[0], children),
    )
  return { tb, qc, wrapper }
}

describe('useGraphData', () => {
  test('temp 24h: queries 5m aggHistory (AVG/MIN/MAX) + raw runs from 6h before window', async () => {
    const { tb, wrapper } = setup()
    const { start } = rangeWindow('24h', NOW)
    const bucket = 5 * 60_000
    tb.buckets = {
      d1: {
        pt100_temp_c: {
          AVG: [
            { ts: start, value: 26.2 },
            { ts: start + bucket, value: 28.9 },
            { ts: start + 2 * bucket, value: 27.1 },
          ],
          MIN: [
            { ts: start, value: 25.8 },
            { ts: start + bucket, value: 28.1 },
            { ts: start + 2 * bucket, value: 26.5 },
          ],
          MAX: [
            { ts: start, value: 26.5 },
            { ts: start + bucket, value: 29.4 },
            { ts: start + 2 * bucket, value: 27.5 },
          ],
        },
      },
    }
    tb.histories = {
      d1: {
        relay1_on: [
          { ts: start - 2 * HOUR, value: true },
          { ts: start + 4 * HOUR, value: false },
        ],
        cooling_on: [
          { ts: start + HOUR, value: true },
          { ts: start + 2 * HOUR, value: false },
        ],
        wash_phase: [
          { ts: start + 3 * HOUR, value: 'ON' },
          { ts: start + 3 * HOUR + 120_000, value: 'OFF' },
        ],
      },
    }

    const { result } = renderHook(
      () => useGraphData('d1', 'temp', '24h', { tempKey: 'pt100_temp_c', band: [24, 28], now: NOW }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.error).toBe(false)
    expect(result.current.points).toHaveLength(3)
    expect(result.current.stats?.min).toBe(25.8)
    expect(result.current.stats?.max).toBe(29.4)
    expect(result.current.stats?.avg).toBeCloseTo((26.2 + 28.9 + 27.1) / 3, 5)
    expect(result.current.outEvents).toEqual([
      { start: start + bucket, end: start + 2 * bucket, worst: 29.4, side: 'high' },
    ])
    expect(result.current.runs24).toEqual({
      pump: [[start, start + 4 * HOUR]],
      chiller: [[start + HOUR, start + 2 * HOUR]],
      wash: [[start + 3 * HOUR, start + 3 * HOUR + 120_000]],
    })
    expect(result.current.dailyRuns).toEqual([])

    const tempCalls = tb.aggCalls.filter((c) => c.keys.includes('pt100_temp_c'))
    expect(tempCalls.map((c) => c.agg).sort()).toEqual(['AVG', 'MAX', 'MIN'])
    for (const c of tempCalls) {
      expect(c.intervalMs).toBe(5 * 60_000)
      expect(c.startTs).toBe(start)
      expect(c.endTs).toBe(NOW)
    }
  })

  test('ph 7d: queries 1h water_ph buckets + DAY AVG runs for 7 days of dailyRuns', async () => {
    const { tb, wrapper } = setup()
    const { start } = rangeWindow('7d', NOW)
    const days = Array.from({ length: 7 }, (_, i) => start + i * DAY)
    tb.buckets = {
      d1: {
        water_ph: {
          AVG: [{ ts: start + HOUR, value: 7.5 }, { ts: start + 2 * HOUR, value: 7.7 }],
          MIN: [{ ts: start + HOUR, value: 7.4 }, { ts: start + 2 * HOUR, value: 7.6 }],
          MAX: [{ ts: start + HOUR, value: 7.6 }, { ts: start + 2 * HOUR, value: 7.8 }],
        },
        relay1_on: { AVG: days.map((ts) => ({ ts, value: 0.5 })) },
        cooling_on: { AVG: days.map((ts) => ({ ts, value: 0.25 })) },
        wash_running: { AVG: days.map((ts) => ({ ts, value: 0.1 })) },
      },
    }

    const { result } = renderHook(
      () => useGraphData('d1', 'ph', '7d', { band: [7.0, 8.2], now: NOW }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.runs24).toBeNull()
    expect(result.current.points).toHaveLength(2)
    expect(result.current.stats).toEqual({
      min: 7.4,
      avg: 7.6,
      max: 7.8,
      minTs: start + HOUR,
      maxTs: start + 2 * HOUR,
    })
    expect(result.current.dailyRuns).toHaveLength(7)
    // Full past day: 0.5 * 24 = 12 h; today (15:00): 0.5 * 15 = 7.5 h
    expect(result.current.dailyRuns[0].pumpHrs).toBeCloseTo(12, 5)
    expect(result.current.dailyRuns[0].chillerHrs).toBeCloseTo(6, 5)
    expect(result.current.dailyRuns[6].pumpHrs).toBeCloseTo(7.5, 5)

    const phCalls = tb.aggCalls.filter((c) => c.keys.includes('water_ph'))
    expect(phCalls).toHaveLength(3)
    for (const c of phCalls) expect(c.intervalMs).toBe(HOUR)

    const runCall = tb.aggCalls.find((c) => c.keys.includes('relay1_on'))
    expect(runCall).toMatchObject({
      keys: ['relay1_on', 'cooling_on', 'wash_running'],
      intervalMs: DAY,
      agg: 'AVG',
    })
  })

  test('power 30d: queries current + prior 30d MIN/MAX energy, computes bars, summary, compare & dailyRuns', async () => {
    const { tb, wrapper } = setup()
    const { start } = rangeWindow('30d', NOW)
    const prevStart = start - 30 * DAY
    const allDays = Array.from({ length: 60 }, (_, i) => prevStart + i * DAY)

    const pumpMin: Array<{ ts: number; value: number }> = []
    const pumpMax: Array<{ ts: number; value: number }> = []
    const chillerMin: Array<{ ts: number; value: number }> = []
    const chillerMax: Array<{ ts: number; value: number }> = []
    let pAcc = 0
    let cAcc = 0
    for (let i = 0; i < allDays.length; i++) {
      const pDelta = i >= 30 ? 2000 : 1000
      const cDelta = i >= 30 ? 4000 : 2000
      pumpMin.push({ ts: allDays[i], value: pAcc })
      pumpMax.push({ ts: allDays[i], value: pAcc + pDelta })
      chillerMin.push({ ts: allDays[i], value: cAcc })
      chillerMax.push({ ts: allDays[i], value: cAcc + cDelta })
      pAcc += pDelta
      cAcc += cDelta
    }

    tb.buckets = {
      d1: {
        pump_energy_wh: { MIN: pumpMin, MAX: pumpMax },
        chiller_energy_wh: { MIN: chillerMin, MAX: chillerMax },
        pump_power_w: { AVG: allDays.slice(30).map((ts, i) => ({ ts, value: i === 5 ? 220 : 160 })) },
        chiller_power_w: { AVG: allDays.slice(30).map((ts, i) => ({ ts, value: i === 5 ? 780 : 500 })) },
        relay1_on: { AVG: allDays.slice(30).map((ts) => ({ ts, value: 0.5 })) },
        cooling_on: { AVG: allDays.slice(30).map((ts) => ({ ts, value: 0.25 })) },
        wash_running: { AVG: allDays.slice(30).map((ts) => ({ ts, value: 0 })) },
      },
    }

    const { result } = renderHook(
      () => useGraphData('d1', 'power', '30d', { unitPrice: 5, now: NOW }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.runs24).toBeNull()
    expect(result.current.bars).toHaveLength(30)
    expect(result.current.dailyRuns).toHaveLength(30)
    expect(result.current.energy).toEqual({
      pumpKwh: 60,
      chillerKwh: 120,
      totalKwh: 180,
      costBaht: 900,
      compare: { text: 'มากขึ้น 100%', level: 'warn' },
      incompleteBefore: false,
      hasGaps: false,
    })
    expect(result.current.powerLines.pump).toHaveLength(30)
    expect(result.current.powerLines.chiller).toHaveLength(30)
    expect(result.current.powerPeak).toEqual({
      ts: allDays[35],
      pumpW: 220,
      chillerW: 780,
      totalW: 1000,
    })

    const energyCalls = tb.aggCalls.filter((c) => c.keys.includes('pump_energy_wh'))
    expect(energyCalls.map((c) => c.agg).sort()).toEqual(['MAX', 'MIN'])
    for (const c of energyCalls) {
      expect(c.startTs).toBe(prevStart)
      expect(c.endTs).toBe(NOW)
      expect(c.intervalMs).toBe(DAY)
    }

    const wattCall = tb.aggCalls.find((c) => c.keys.includes('pump_power_w'))
    expect(wattCall).toMatchObject({
      keys: ['pump_power_w', 'chiller_power_w'],
      startTs: start,
      endTs: NOW,
      intervalMs: DAY,
      agg: 'AVG',
    })
  })

  test('power 24h: powerPeak ignores non-finite values and handles single-meter points', async () => {
    const { tb, wrapper } = setup()
    const { start } = rangeWindow('24h', NOW)
    const bucket = 5 * 60_000
    tb.buckets = {
      d1: {
        pump_power_w: {
          AVG: [
            { ts: start, value: 180 },
            { ts: start + bucket, value: Number.NaN },
            { ts: start + 2 * bucket, value: 190 },
          ],
        },
        chiller_power_w: {
          AVG: [
            { ts: start, value: 700 },
            { ts: start + bucket, value: 800 },
          ],
        },
      },
    }

    const { result } = renderHook(
      () => useGraphData('d1', 'power', '24h', { now: NOW }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.energy?.totalKwh).toBeNull()
    expect(result.current.powerPeak).toEqual({
      ts: start,
      pumpW: 180,
      chillerW: 700,
      totalW: 880,
    })
  })

  test('power 30d: marks incompleteBefore when prior window has no data', async () => {
    const { tb, wrapper } = setup()
    const { start } = rangeWindow('30d', NOW)
    const curDays = Array.from({ length: 30 }, (_, i) => start + i * DAY)
    tb.buckets = {
      d1: {
        pump_energy_wh: {
          MIN: curDays.map((ts, i) => ({ ts, value: i * 1000 })),
          MAX: curDays.map((ts, i) => ({ ts, value: i * 1000 + 1000 })),
        },
      },
    }

    const { result } = renderHook(
      () => useGraphData('d1', 'power', '30d', { unitPrice: 4.5, now: NOW }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.energy?.totalKwh).toBe(30)
    expect(result.current.energy?.costBaht).toBe(135)
    expect(result.current.energy?.incompleteBefore).toBe(true)
    expect(result.current.energy?.compare).toBeNull()
  })

  test('sets error: true when no cached data and retry() refetches', async () => {
    const { tb, wrapper } = setup()
    const orig = tb.aggHistory.bind(tb)
    tb.aggHistory = async () => { throw new Error('network') }

    const { result } = renderHook(
      () => useGraphData('d1', 'temp', '24h', { now: NOW }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.error).toBe(true))
    expect(result.current.loading).toBe(false)

    tb.aggHistory = orig
    tb.buckets = { d1: { pt100_temp_c: [{ ts: NOW - HOUR, value: 26.5 }] } }
    act(() => result.current.retry())

    await waitFor(() => expect(result.current.error).toBe(false))
    expect(result.current.points).toHaveLength(1)
  })

  test('shares warm cache across consumers and respects enabled: false', async () => {
    const { tb, wrapper } = setup()
    tb.buckets = { d1: { water_ph: [{ ts: NOW - HOUR, value: 7.5 }] } }

    const first = renderHook(() => useGraphData('d1', 'ph', '24h', { now: NOW }), { wrapper })
    await waitFor(() => expect(first.result.current.loading).toBe(false))
    const callsAfterFirst = tb.aggCalls.length

    const second = renderHook(() => useGraphData('d1', 'ph', '24h', { now: NOW }), { wrapper })
    await waitFor(() => expect(second.result.current.loading).toBe(false))
    expect(second.result.current.points).toHaveLength(1)
    expect(tb.aggCalls.length).toBe(callsAfterFirst)

    const disabled = renderHook(() => useGraphData('d1', 'temp', '7d', { enabled: false, now: NOW }), { wrapper })
    expect(disabled.result.current.loading).toBe(false)
    expect(tb.aggCalls.length).toBe(callsAfterFirst)
  })
})
