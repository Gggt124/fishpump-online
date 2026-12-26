import { useState } from 'react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { qk, STALE_TIME } from '@/app/queryKeys'
import { energyBars, rangeEnergySummary, type EnergyBar, type RangeEnergySummary } from '@/domain/energy'
import {
  DAY,
  outOfRange,
  RANGES,
  rangeWindow,
  seriesStats,
  type RangeId,
  type SeriesStats,
  type Span as OutSpan,
} from '@/domain/history'
import { DEFAULT_RANGES } from '@/domain/rules'
import { dailyRunHours, runSpans, washingPoints, type DailyRunHours } from '@/domain/runs'
import type { TbClient } from '@/tb/client'
import { useTb } from '@/tb/context'
import type { TsValue } from '@/tb/live'
import type { Runs } from './useRuns'

export type GraphKind = 'temp' | 'ph' | 'power'

export interface UseGraphDataOpts {
  tempKey?: string
  band?: [number, number]
  unitPrice?: number
  now?: number
  enabled?: boolean
}

export interface PowerPeak {
  ts: number
  pumpW: number | null
  chillerW: number | null
  totalW: number
}

export interface GraphData {
  kind: GraphKind
  range: RangeId
  start: number
  end: number
  points: TsValue[]
  stats: SeriesStats | null
  outEvents: OutSpan[]
  bars: EnergyBar[]
  energy: RangeEnergySummary | null
  powerLines: { pump: TsValue[]; chiller: TsValue[] }
  powerPeak: PowerPeak | null
  runs24: Runs | null
  dailyRuns: DailyRunHours[]
  loading: boolean
  error: boolean
  retry: () => void
}

const BEFORE_MS = 6 * 3_600_000
const ENERGY_KEYS = ['pump_energy_wh', 'chiller_energy_wh']
const POWER_KEYS = ['pump_power_w', 'chiller_power_w']
const RUNS_24H_KEYS = ['relay1_on', 'cooling_on', 'wash_phase']
const RUNS_DAILY_KEYS = ['relay1_on', 'cooling_on', 'wash_running']

function computePowerPeak(pump: TsValue[], chiller: TsValue[]): PowerPeak | null {
  const byTs = new Map<number, { pumpW: number | null; chillerW: number | null }>()
  for (const p of pump) {
    if (typeof p.value !== 'number' || !Number.isFinite(p.value)) continue
    const cur = byTs.get(p.ts) ?? { pumpW: null, chillerW: null }
    cur.pumpW = p.value
    byTs.set(p.ts, cur)
  }
  for (const c of chiller) {
    if (typeof c.value !== 'number' || !Number.isFinite(c.value)) continue
    const cur = byTs.get(c.ts) ?? { pumpW: null, chillerW: null }
    cur.chillerW = c.value
    byTs.set(c.ts, cur)
  }
  if (byTs.size === 0) return null
  let best: PowerPeak | null = null
  const timestamps = [...byTs.keys()].sort((a, b) => a - b)
  for (const ts of timestamps) {
    const { pumpW, chillerW } = byTs.get(ts)!
    const totalW = (pumpW ?? 0) + (chillerW ?? 0)
    if (!best || totalW >= best.totalW) {
      best = { ts, pumpW, chillerW, totalW }
    }
  }
  return best
}

/** Query option builders shared between useGraphData and idle/intent prefetching. */
export function waterGraphQueryOptions(
  tb: TbClient,
  pondId: string,
  range: RangeId,
  kind: 'temp' | 'ph',
  seriesKey: string,
  now?: number,
) {
  const cfg = RANGES[range]
  return queryOptions({
    queryKey: qk.graphSeries(pondId, range, kind, seriesKey),
    queryFn: async () => {
      const end = now ?? Date.now()
      const { start } = rangeWindow(range, end)
      const [avgRes, minRes, maxRes] = await Promise.all([
        tb.aggHistory(pondId, [seriesKey], start, end, cfg.bucketMs, 'AVG'),
        tb.aggHistory(pondId, [seriesKey], start, end, cfg.bucketMs, 'MIN'),
        tb.aggHistory(pondId, [seriesKey], start, end, cfg.bucketMs, 'MAX'),
      ])
      return {
        start,
        end,
        avg: avgRes[seriesKey] ?? [],
        min: minRes[seriesKey] ?? [],
        max: maxRes[seriesKey] ?? [],
      }
    },
    staleTime: STALE_TIME.history,
    refetchInterval: 5 * 60_000,
  })
}

export function powerGraphQueryOptions(tb: TbClient, pondId: string, range: RangeId, now?: number) {
  const cfg = RANGES[range]
  return queryOptions({
    queryKey: qk.graph(pondId, range, 'power'),
    queryFn: async () => {
      const end = now ?? Date.now()
      const { start } = rangeWindow(range, end)
      const prevStart = start - cfg.spanMs
      const bucketMs = cfg.energyBucketMs
      const [minRes, maxRes] = await Promise.all([
        tb.aggHistory(pondId, ENERGY_KEYS, prevStart, end, bucketMs, 'MIN'),
        tb.aggHistory(pondId, ENERGY_KEYS, prevStart, end, bucketMs, 'MAX'),
      ])
      const pump = { min: minRes.pump_energy_wh ?? [], max: maxRes.pump_energy_wh ?? [] }
      const chiller = { min: minRes.chiller_energy_wh ?? [], max: maxRes.chiller_energy_wh ?? [] }
      return {
        start,
        end,
        bars: energyBars(start, end, bucketMs, pump, chiller),
        beforeBars: energyBars(prevStart, start, bucketMs, pump, chiller),
      }
    },
    staleTime: STALE_TIME.history,
    refetchInterval: 5 * 60_000,
  })
}

export function powerLinesGraphQueryOptions(tb: TbClient, pondId: string, range: RangeId, now?: number) {
  const cfg = RANGES[range]
  return queryOptions({
    queryKey: qk.graphSeries(pondId, range, 'power', 'power_w'),
    queryFn: async () => {
      const end = now ?? Date.now()
      const { start } = rangeWindow(range, end)
      const res = await tb.aggHistory(pondId, POWER_KEYS, start, end, cfg.bucketMs, 'AVG')
      return {
        start,
        end,
        pump: res.pump_power_w ?? [],
        chiller: res.chiller_power_w ?? [],
      }
    },
    staleTime: STALE_TIME.history,
    refetchInterval: 5 * 60_000,
  })
}

export function runs24GraphQueryOptions(tb: TbClient, pondId: string, now?: number) {
  return queryOptions({
    queryKey: qk.graphRuns(pondId, '24h'),
    queryFn: () => {
      const end = now ?? Date.now()
      return tb.history(pondId, RUNS_24H_KEYS, end - DAY - BEFORE_MS, end)
    },
    staleTime: STALE_TIME.history,
    refetchInterval: 5 * 60_000,
  })
}

export function runsDailyGraphQueryOptions(tb: TbClient, pondId: string, range: RangeId, now?: number) {
  return queryOptions({
    queryKey: qk.graphRuns(pondId, range),
    queryFn: () => {
      const end = now ?? Date.now()
      const { start } = rangeWindow(range, end)
      return tb.aggHistory(pondId, RUNS_DAILY_KEYS, start, end, DAY, 'AVG')
    },
    staleTime: STALE_TIME.history,
    refetchInterval: 5 * 60_000,
  })
}

/**
 * Shared TanStack Query hook for PondDesk, /graph, and /graph/full so switching views or opening
 * full-screen reuses warm cached data (staleTime 60s, refetch every 5m).
 */
export function useGraphData(
  pondId: string,
  kind: GraphKind,
  range: RangeId,
  opts: UseGraphDataOpts = {},
): GraphData {
  const tb = useTb()
  const [mountNow] = useState(() => Date.now())
  const enabled = opts.enabled ?? true
  const isPower = kind === 'power'
  const waterKind: 'temp' | 'ph' = kind === 'ph' ? 'ph' : 'temp'
  const seriesKey = kind === 'temp' ? (opts.tempKey ?? 'pt100_temp_c') : 'water_ph'
  const band = opts.band ?? (kind === 'temp' ? DEFAULT_RANGES.temp : DEFAULT_RANGES.ph)
  const unitPrice = opts.unitPrice ?? 5
  const cfg = RANGES[range]

  const waterQ = useQuery({
    ...waterGraphQueryOptions(tb, pondId, range, waterKind, seriesKey, opts.now),
    enabled: enabled && !isPower && seriesKey.length > 0,
  })

  const powerQ = useQuery({
    ...powerGraphQueryOptions(tb, pondId, range, opts.now),
    enabled: enabled && isPower,
  })

  const powerLinesQ = useQuery({
    ...powerLinesGraphQueryOptions(tb, pondId, range, opts.now),
    enabled: enabled && isPower,
  })

  const runs24Q = useQuery({
    ...runs24GraphQueryOptions(tb, pondId, opts.now),
    enabled: enabled && range === '24h',
  })

  const runsDailyQ = useQuery({
    ...runsDailyGraphQueryOptions(tb, pondId, range, opts.now),
    enabled: enabled && range !== '24h',
  })

  const runsQ = range === '24h' ? runs24Q : runsDailyQ
  const error = isPower
    ? (powerQ.isError && powerQ.data === undefined) || (powerLinesQ.isError && powerLinesQ.data === undefined)
    : waterQ.isError && waterQ.data === undefined
  const mainLoading = isPower ? powerQ.isPending || powerLinesQ.isPending : waterQ.isPending
  const loading = enabled && !error && (mainLoading || runsQ.isPending)

  const mainData = isPower ? (powerQ.data ?? powerLinesQ.data) : waterQ.data
  const calcNow = opts.now ?? mainData?.end ?? mountNow
  const fallbackWin = rangeWindow(range, calcNow)
  const start = mainData?.start ?? fallbackWin.start
  const end = mainData?.end ?? fallbackWin.end

  const points: TsValue[] = !isPower && waterQ.data ? waterQ.data.avg : []
  const stats = !isPower && waterQ.data
    ? seriesStats(waterQ.data.avg, waterQ.data.min, waterQ.data.max)
    : null
  const outEvents: OutSpan[] = !isPower && waterQ.data
    ? outOfRange(waterQ.data.min, waterQ.data.max, band, cfg.bucketMs)
        .map((s) => ({ ...s, end: Math.min(s.end, waterQ.data.end) }))
        .sort((a, b) => b.start - a.start)
    : []

  const bars: EnergyBar[] = isPower && powerQ.data ? powerQ.data.bars : []
  const energy = isPower && powerQ.data
    ? rangeEnergySummary(powerQ.data.bars, powerQ.data.beforeBars, unitPrice)
    : null
  const powerLines = isPower && powerLinesQ.data
    ? { pump: powerLinesQ.data.pump, chiller: powerLinesQ.data.chiller }
    : { pump: [], chiller: [] }
  const powerPeak = isPower ? computePowerPeak(powerLines.pump, powerLines.chiller) : null

  const runs24: Runs | null = range === '24h' && runs24Q.data
    ? {
        pump: runSpans(runs24Q.data.relay1_on ?? [], calcNow - DAY, calcNow),
        chiller: runSpans(runs24Q.data.cooling_on ?? [], calcNow - DAY, calcNow),
        wash: runSpans(washingPoints(runs24Q.data.wash_phase ?? []), calcNow - DAY, calcNow),
      }
    : null

  const dailyRuns: DailyRunHours[] = range !== '24h' && runsDailyQ.data
    ? dailyRunHours(
        {
          pump: runsDailyQ.data.relay1_on ?? [],
          chiller: runsDailyQ.data.cooling_on ?? [],
          wash: runsDailyQ.data.wash_running ?? [],
        },
        start,
        end,
        calcNow,
      )
    : []

  const retry = () => {
    if (isPower) {
      void powerQ.refetch()
      void powerLinesQ.refetch()
    } else {
      void waterQ.refetch()
    }
    void runsQ.refetch()
  }

  return {
    kind,
    range,
    start,
    end,
    points,
    stats,
    outEvents,
    bars,
    energy,
    powerLines,
    powerPeak,
    runs24,
    dailyRuns,
    loading,
    error,
    retry,
  }
}
